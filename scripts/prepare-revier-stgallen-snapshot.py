"""Prepare the dated official SG archive, without network or geometry repair.

Requires isolated pyproj==3.7.2 and pyshp==2.3.1. The archive is available from
the official geo33 download under CC BY 4.0. Supply its local path explicitly.
The generated WGS84 snapshot records the coordinate conversion, not a survey.
"""
import argparse
import collections
import hashlib
import io
import json
import logging
import math
from pathlib import Path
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
import shapefile

assert pyproj.__version__ == '3.7.2' and shapefile.__version__ == '2.3.1'
network.set_network_enabled(False)
archive = Path(args.archive).read_bytes()
archive_hash = hashlib.sha256(archive).hexdigest()
assert archive_hash == '09b79880a3af85fdb0eb282527df8af6f9f45ef49ed17dff757c7d0adaf9600d'
transform = Transformer.from_crs(2056, 4326, always_xy=True,
    allow_ballpark=False, only_best=True, authority='EPSG')
assert transform.accuracy == 1.0
operation_ids = [o.to_json_dict().get('id') for o in transform.operations]
assert {'authority': 'EPSG', 'code': 1676} in operation_ids

warnings = []
class Capture(logging.Handler):
    def emit(self, record):
        warnings.append(record.getMessage())
handler = Capture()
shapefile.logger.addHandler(handler)

features, seen, categories = [], set(), collections.Counter()
counts = {'originalPositions': 0, 'originalRings': 0, 'outputPositions': 0, 'outputRings': 0}
maximum_roundtrip_metres = 0.0
with zipfile.ZipFile(io.BytesIO(archive)) as z:
    reader = shapefile.Reader(shp=io.BytesIO(z.read('2024-08-19/JR_REVIER_F.shp')),
        shx=io.BytesIO(z.read('2024-08-19/JR_REVIER_F.shx')),
        dbf=io.BytesIO(z.read('2024-08-19/JR_REVIER_F.dbf')), encoding='utf-8')
    records = list(reader.iterRecords(fields=['R_NR', 'R_NAME', 'R_KAT']))
    shapes = list(reader.iterShapes())
    assert len(records) == len(shapes) == 188
    for record, shape in zip(records, shapes):
        row = record.as_dict()
        assert set(row) == {'R_NR', 'R_NAME', 'R_KAT'}
        identity = str(row['R_NR'])
        assert identity.isdecimal() and identity not in seen
        assert isinstance(row['R_NAME'], str) and row['R_NAME'] == row['R_NAME'].strip()
        assert isinstance(row['R_KAT'], str)
        seen.add(identity)
        categories[row['R_KAT']] += 1
        assert shape.shapeType == 5
        indices = list(shape.parts) + [len(shape.points)]
        original_rings = [[list(point) for point in shape.points[indices[i]:indices[i + 1]]]
            for i in range(len(indices) - 1)]
        assert all(len(ring) >= 4 and ring[0] == ring[-1] for ring in original_rings)
        # Pyshp groups clockwise SHP shells and their contained holes into
        # GeoJSON polygons. Every original ring and its point order is checked
        # below; warnings or a discarded/reversed/duplicated ring are fatal.
        geo = shape.__geo_interface__
        assert geo['type'] in ['Polygon', 'MultiPolygon']
        polygons = [geo['coordinates']] if geo['type'] == 'Polygon' else geo['coordinates']
        rings = [ring for polygon in polygons for ring in polygon]
        ring_key = lambda ring: tuple(tuple(p) for p in ring)
        assert collections.Counter(map(ring_key, original_rings)) == collections.Counter(map(ring_key, rings))
        counts['originalPositions'] += len(shape.points)
        counts['originalRings'] += len(original_rings)
        converted_polygons = []
        for polygon in polygons:
            converted_rings = []
            for ring in polygon:
                output_ring = []
                for easting, northing in ring:
                    lon, lat = transform.transform(easting, northing, errcheck=True)
                    assert math.isfinite(lon) and math.isfinite(lat) and 8 < lon < 11 and 46 < lat < 49
                    back_x, back_y = transform.transform(lon, lat,
                        direction=TransformDirection.INVERSE, errcheck=True)
                    residual = math.hypot(back_x - easting, back_y - northing)
                    maximum_roundtrip_metres = max(maximum_roundtrip_metres, residual)
                    assert residual < 0.01  # numerical consistency, not field accuracy
                    output_ring.append([lon, lat])
                assert output_ring[0] == output_ring[-1]
                counts['outputPositions'] += len(output_ring)
                counts['outputRings'] += 1
                converted_rings.append(output_ring)
            converted_polygons.append(converted_rings)
        geometry = {'type': geo['type'], 'coordinates': converted_polygons[0]
            if geo['type'] == 'Polygon' else converted_polygons}
        features.append({'type': 'Feature', 'id': identity, 'properties': {
            'R_NR': identity, 'R_NAME': row['R_NAME'], 'R_KAT': row['R_KAT']}, 'geometry': geometry})
shapefile.logger.removeHandler(handler)
assert not warnings, warnings
assert counts == {'originalPositions': 131201, 'originalRings': 271,
    'outputPositions': 131201, 'outputRings': 271}
assert categories == {'Autobahn': 9, 'Eidg. Jagdbanngebiet': 1, 'Federwildschongebiet': 8,
    'Jagdgebiet': 144, 'Kant. Wildasyl': 3, 'Nat. Wasservogelschutzgebiet': 4, 'Nichtjagdgebiet': 19}
provenance = {'archiveSha256': archive_hash, 'sourceCrs': 'EPSG:2056', 'targetCrs': 'EPSG:4326',
    'operation': 'EPSG:1676', 'operationAccuracyMetres': 1,
    'datasetDate': '2024-08-19', 'fetchedAt': '2026-12-01T12:25:17.219Z'}
value = {'type': 'FeatureCollection', 'provenance': provenance, 'features': features}
encoded = (json.dumps(value, ensure_ascii=False, separators=(',', ':'), allow_nan=False) + '\n').encode('utf-8')
assert len(encoded) < 8 * 1024 * 1024
destination = Path(args.output)
destination.parent.mkdir(parents=True, exist_ok=True)
with destination.open('xb') as f:
    f.write(encoded)
report = {'state': 'dated_archive_transformed_without_point_reduction', 'provenance': provenance,
    'pyproj': pyproj.__version__, 'proj': pyproj.proj_version_str, 'pyshp': shapefile.__version__,
    'networkEnabled': False, 'operationIds': operation_ids, 'definition': transform.definition,
    'operationDescription': transform.description, 'objects': len(features), 'counts': counts,
    'categories': dict(categories), 'maximumNumericalRoundtripMetres': maximum_roundtrip_metres,
    'numericalRoundtripIsNotSourceAccuracy': True, 'sourceLocationAccuracyMetres': [10, 25],
    'output': str(destination.resolve()), 'bytes': len(encoded),
    'sha256': hashlib.sha256(encoded).hexdigest(), 'warnings': warnings, 'contactFieldsRead': False}
with Path(args.report).open('x', encoding='utf-8') as f:
    json.dump(report, f, ensure_ascii=False, indent=2)
    f.write('\n')
print(json.dumps({key: report[key] for key in ['state', 'objects', 'counts', 'maximumNumericalRoundtripMetres', 'bytes', 'sha256']}))
