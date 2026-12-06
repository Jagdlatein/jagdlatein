// Historical source-snapshot input only. Runtime route loaders never use this.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const reviewedVerifyCodeSourceSha256 = '69f5a6850e8275699303d4c9d360c54b122707896a81e96243731844c8193603';
const contexts = Object.freeze([
  ['      .maybeSingle();\n', '    ', '\n    if (codeError) {'],
  ['        .eq("email", email).eq("code_hash", loginCode.code_hash);\n', '      ', '\n      return NextResponse.json(\n        {\n          success: false,\n          message: "Login-Code ist abgelaufen.",'],
  ['      .eq("attempts", attempts).select("email").maybeSingle();\n', '    ', '    if (attemptError) return NextResponse.json({ success: false, message: "Serverfehler." }, { status: 500 });'],
  ['      loginCode.code_hash\n    );\n', '    ', '\n    if (!validCode) {'],
  ['      .maybeSingle();\n', '    ', '\n    if (profileError || !profile || normalizeAccountEmail(profile.email) !== email) {'],
  ['      : await resolveSubscriptionAccess(supabase, email, { legacyPaid: profile.is_premium === true });\n', '    ', '    const accountToken = createAccountSession(email, Date.now(), {'],
  ['      ...(isAccountGenerationEnabled() ? { accountGeneration: profile.account_generation } : {}),\n    });\n', '    ', '    if (!accountToken) return NextResponse.json({ success: false, message: "Die Anmeldung ist derzeit nicht verfügbar." }, { status: 503 });'],
  ['      .eq("email", email).eq("code_hash", loginCode.code_hash).select("email").maybeSingle();\n', '    ', '    if (consumeError) return NextResponse.json({ success: false, message: "Serverfehler." }, { status: 500 });'],
]);
const controlledCatch = '    if (error instanceof AuthRequestBodyError) return NextResponse.json(\n      { success: false, message: error.message }, { status: error.status });\n';
function restoreVerifyCodeBeforeLifecycle(source) {
  assert.equal(typeof source, 'string');
  source = source.replaceAll('\r\n', '\n');
  assert.equal(createHash('sha256').update(source).digest('hex'), reviewedVerifyCodeSourceSha256, 'Only the exact reviewed verify-code source may be projected');
  assert.equal(contexts.length, 8);
  for (const [before, indent, after] of contexts) {
    const segment = before + indent + 'assertAuthRequestActive(req);\n' + after;
    assert.equal(source.split(segment).length, 2, 'Exactly one active check in its reviewed context');
    source = source.replace(segment, before + after);
  }
  const catchBefore = '  } catch (error) {\n', catchAfter = '    console.error("Verify-Code Fehler:", error);';
  const catchSegment = catchBefore + controlledCatch + catchAfter;
  assert.equal(source.split(catchSegment).length, 2, 'Exactly one controlled outer catch');
  return source.replace(catchSegment, catchBefore + catchAfter);
}
module.exports = { reviewedVerifyCodeSourceSha256, restoreVerifyCodeBeforeLifecycle };
