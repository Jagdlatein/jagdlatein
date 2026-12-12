"""Prepare the official dated Bern Wildraum original; no network or repairs.

Requires existing isolated pyproj==3.7.2. Supply the public official GPKG ZIP
explicitly. Wildräume are management perimeters, not leased private Reviere.
EPSG:1676 operation metadata does not certify source accuracy or hunting rights.
"""
import argparse
import collections
import hashlib
import io
import json
import math
from pathlib import Path
import sqlite3
import struct
import sys
import zipfile

parser = argparse.ArgumentParser()
parser.add_argument('--runtime', required=True)
parser.add_argument('--archive', required=True)
parser.add_argument('--output', required=True)
parser.add_argument('--report', required=True)
args = parser.parse_args()
sys.path.insert(0, str(Path(args.runtime).resolve()))
import pyproj
from pyproj import Transformer, network
from pyproj.enums import TransformDirection

assert pyproj.__version__ == '3.7.2'
network.set_network_enabled(False)
archive = Path(args.archive).read_bytes()
archive_hash = hashlib.sha256(archive).hexdigest()
assert archive_hash == '3044fa94a504d0f2e47ca63b10f771ac63713851d64b9382296dcea84118d205'
with zipfile.ZipFile(io.BytesIO(archive)) as zipped:
    original = zipped.read('WILDRAUM.gpkg')
gpkg_hash = hashlib.sha256(original).hexdigest()
assert gpkg_hash == '1afd10b4eb6271f6edd428a55bb9be0acb151fcdb4bd638199471891ea5e12ab'
connection = sqlite3.connect(':memory:')
connection.deserialize(original)
connection.execute('pragma query_only=ON')
assert connection.execute('select * from gpkg_geometry_columns').fetchall() == [
    ('geodb.wildraum_wildr_vw', 'geometry', 'GEOMETRY', 2056, 0, 0)]
fields = [row[1] for row in connection.execute('pragma table_info("geodb.wildraum_wildr_vw")')]
assert fields == ['fid', 'geometry', 'objectid', 'wrnr', 'wildrt_wrname_de', 'wildrt_wrname_fr', 'area_ha']
records = connection.execute('select * from "geodb.wildraum_wildr_vw"').fetchall()
assert len(records) == 17
transform = Transformer.from_crs(2056, 4326, always_xy=True,
    allow_ballpark=False, only_best=True, authority='EPSG')
assert transform.accuracy == 1.0
operation_ids = [op.to_json_dict().get('id') for op in transform.operations]
assert {'authority': 'EPSG', 'code': 1676} in operation_ids

def parse_wkb(blob, offset):
    assert blob[offset] in (0, 1)
    endian = '<' if blob[offset] else '>'
    kind, count = struct.unpack_from(endian + 'II', blob, offset + 1)
    cursor = offset + 9
    if kind == 3:
        rings = []
        for _ in range(count):
            size, = struct.unpack_from(endian + 'I', blob, cursor)
            cursor += 4
            ring = [list(struct.unpack_from(endian + 'dd', blob, cursor + 16 * i)) for i in range(size)]
            cursor += 16 * size
            assert len(ring) >= 4 and ring[0] == ring[-1]
            assert all(math.isfinite(value) for point in ring for value in point)
            rings.append(ring)
        return {'type': 'Polygon', 'coordinates': rings}, cursor
    assert kind == 6
    polygons = []
    for _ in range(count):
        polygon, cursor = parse_wkb(blob, cursor)
        assert polygon['type'] == 'Polygon'
        polygons.append(polygon['coordinates'])
    return {'type': 'MultiPolygon', 'coordinates': polygons}, cursor

features, catalogue, seen = [], [], set()
counts = {'objects': 0, 'originalParts': 0, 'originalRings': 0, 'originalPositions': 0,
    'outputParts': 0, 'outputRings': 0, 'outputPositions': 0}
maximum_roundtrip_metres = 0.0
for record in records:
    row = dict(zip(fields, record))
    blob = row['geometry']
    assert blob[:2] == b'GP'
    flags = blob[3]
    assert struct.unpack_from('<i' if flags & 1 else '>i', blob, 4)[0] == 2056
    offset = 8 + 8 * {0: 0, 1: 4, 2: 6, 3: 6, 4: 8}[(flags >> 1) & 7]
    original_geometry, end = parse_wkb(blob, offset)
    assert end == len(blob)
    number = row['wrnr']
    assert type(number) is int and 1 <= number <= 17 and number not in seen
    seen.add(number)
    assert all(isinstance(row[key], str) and row[key] == row[key].strip()
        for key in ['wildrt_wrname_de', 'wildrt_wrname_fr'])
    original_parts = [original_geometry['coordinates']] if original_geometry['type'] == 'Polygon' else original_geometry['coordinates']
    converted_parts, own_positions = [], 0
    for original_part in original_parts:
        converted_part = []
        for original_ring in original_part:
            output_ring = []
            for x, y in original_ring:
                lon, lat = transform.transform(x, y, errcheck=True)
                assert math.isfinite(lon) and math.isfinite(lat) and 6 < lon < 9 and 46 < lat < 48
                back_x, back_y = transform.transform(lon, lat, direction=TransformDirection.INVERSE, errcheck=True)
                residual = math.hypot(back_x - x, back_y - y)
                assert residual < 0.01  # numerical consistency, not survey accuracy
                maximum_roundtrip_metres = max(maximum_roundtrip_metres, residual)
                output_ring.append([lon, lat])
            assert output_ring[0] == output_ring[-1] and len(output_ring) == len(original_ring)
            own_positions += len(output_ring)
            converted_part.append(output_ring)
        converted_parts.append(converted_part)
    own_rings = sum(map(len, converted_parts))
    assert own_rings <= 64 and own_positions <= 8192
    geometry = {'type': original_geometry['type'], 'coordinates': converted_parts[0]
        if original_geometry['type'] == 'Polygon' else converted_parts}
    # The native fid/objectid values are exporter-specific. Keep the public
    # Wildraumnummer and exact DE/FR names, without unrelated area attributes.
    features.append({'type': 'Feature', 'id': str(number), 'properties': {
        'wrnr': number, 'wildrt_wrname_de': row['wildrt_wrname_de'],
        'wildrt_wrname_fr': row['wildrt_wrname_fr']}, 'geometry': geometry})
    catalogue.append({'id': str(number), 'name': row['wildrt_wrname_de'],
        'nameFr': row['wildrt_wrname_fr'], 'kind': 'reference-area',
        'positions': own_positions, 'rings': own_rings})
    counts['objects'] += 1
    for prefix in ['original', 'output']:
        counts[prefix + 'Parts'] += len(converted_parts)
        counts[prefix + 'Rings'] += own_rings
        counts[prefix + 'Positions'] += own_positions
assert seen == set(range(1, 18))
assert counts == {'objects': 17, 'originalParts': 20, 'originalRings': 22,
    'originalPositions': 36370, 'outputParts': 20, 'outputRings': 22, 'outputPositions': 36370}
provenance = {'archiveSha256': archive_hash, 'gpkgSha256': gpkg_hash,
    'sourceCrs': 'EPSG:2056', 'targetCrs': 'EPSG:4326', 'operation': 'EPSG:1676',
    'operationAccuracyMetres': 1, 'datasetDate': '2026-01-01',
    'fetchedAt': '2026-12-12T07:35:41.543Z'}
snapshot = {'type': 'FeatureCollection', 'provenance': provenance, 'features': features}
encoded = (json.dumps(snapshot, ensure_ascii=False, separators=(',', ':'), allow_nan=False) + '\n').encode('utf-8')
assert len(encoded) < 2 * 1024 * 1024
destination = Path(args.output)
destination.parent.mkdir(parents=True, exist_ok=True)
with destination.open('xb') as handle:
    handle.write(encoded)
report = {'state': 'bern_original_transformed_without_point_reduction', 'provenance': provenance,
    'counts': counts, 'catalogue': catalogue, 'pyproj': pyproj.__version__, 'proj': pyproj.proj_version_str,
    'operationIds': operation_ids, 'definition': transform.definition,
    'maximumNumericalRoundtripMetres': maximum_roundtrip_metres,
    'numericalRoundtripIsNotSourceAccuracy': True, 'sourceLocationAccuracyMetres': None,
    'networkEnabled': False, 'output': str(destination.resolve()), 'bytes': len(encoded),
    'sha256': hashlib.sha256(encoded).hexdigest(), 'privateFieldsRead': False}
with Path(args.report).open('x', encoding='utf-8') as handle:
    json.dump(report, handle, ensure_ascii=False, indent=2)
    handle.write('\n')
print(json.dumps({key: report[key] for key in ['state', 'counts', 'maximumNumericalRoundtripMetres', 'bytes', 'sha256']}))
