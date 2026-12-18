import { get, list, put, del } from '@vercel/blob';
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { readPool } from './pools.mjs';
import { normalizeCustomFieldDefinitions, validateCustomFieldValues } from './custom-fields.mjs';

const PREFIX = 'bankshield/tests/';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function publicQuestion(question) {
  const { answer, explanation, keywords, sample, ...visible } = question;
  if (Array.isArray(visible.nodes)) {
    visible.nodes = visible.nodes.map(({ answer: nodeAnswer, ...node }) => node);
  }
  return visible;
}

function accessTicket(testId) {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret) throw new Error('ADMIN_SESSION_SECRET must be configured.');
  const payload = Buffer.from(JSON.stringify({ testId })).toString('base64url');
  const signature = createHmac('sha256', secret).update('bankshield-test:' + payload).digest('base64url');
  return payload + '.' + signature;
}

function verifyTicket(ticket) {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret || typeof ticket !== 'string') return null;
  const [payload, provided] = ticket.split('.');
  if (!payload || !provided) return null;
  const expected = createHmac('sha256', secret).update('bankshield-test:' + payload).digest('base64url');
  const a = Buffer.from(provided), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try { const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')); return /^[a-f0-9-]{36}$/i.test(data.testId) ? data.testId : null; }
  catch { return null; }
}

function newAccessCode() {
  return [...randomBytes(16)].map(byte => CODE_ALPHABET[byte & 31]).join('');
}

async function allTests() {
  const blobs = []; let cursor;
  do { const page = await list({ prefix: PREFIX, limit: 1000, cursor }); blobs.push(...page.blobs); cursor = page.hasMore ? page.cursor : undefined; } while (cursor);
  return Promise.all(blobs.map(async blob => {
    const file = await get(blob.pathname, { access: 'private' });
    return file ? { blob, test: JSON.parse(await new Response(file.stream).text()) } : null;
  })).then(rows => rows.filter(Boolean));
}

export async function listTests() {
  const rows = await allTests();
  return rows.map(({ test }) => { const { accessCode, poolSnapshot, ...safe } = test; return { ...safe, accessTicket: accessTicket(test.id) }; }).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function createTest(input) {
  const poolId = typeof input?.poolId === 'string' ? input.poolId : '';
  const pool = await readPool(poolId);
  if (!pool) throw Object.assign(new Error('Choose an available question pool.'), { status: 400 });
  const questionCount = Number(input?.questionCount ?? pool.questionCount);
  const timeLimitMinutes = Number(input?.timeLimitMinutes ?? pool.timeLimitMinutes);
  if (!Number.isInteger(questionCount) || questionCount < 5 || questionCount > 2000 || questionCount > pool.questions.length) {
    throw Object.assign(new Error(`Question count must be 5 to ${Math.min(2000, pool.questions.length)} for this pool.`), { status: 400 });
  }
  if (!Number.isInteger(timeLimitMinutes) || timeLimitMinutes < 1 || timeLimitMinutes > 180) {
    throw Object.assign(new Error('Time limit must be between 1 and 180 minutes.'), { status: 400 });
  }
  const customFields = normalizeCustomFieldDefinitions(input?.customFields);
  let candidate = null;
  let lockedCustomFields = {};
  let lockedCustomFieldKeys = [];
  if (input?.candidate !== undefined) {
    const row = input.candidate;
    if (!row || typeof row.name !== 'string' || !row.name.trim() || row.name.trim().length > 120 || typeof row.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email.trim())) {
      throw Object.assign(new Error('Roster rows need a full name and a valid work email.'), { status: 400 });
    }
    const employeeId = typeof row.employeeId === 'string' ? row.employeeId.trim() : '';
    if (employeeId.length > 80) throw Object.assign(new Error('Employee ID must be 80 characters or fewer.'), { status: 400 });
    candidate = { name: row.name.trim(), email: row.email.trim(), employeeId };
    const supplied = row.customFields && typeof row.customFields === 'object' && !Array.isArray(row.customFields) ? row.customFields : {};
    lockedCustomFieldKeys = Object.keys(supplied);
    const lockedDefinitions = customFields.filter(field => Object.hasOwn(supplied, field.key)).map(field => ({ ...field, required: false }));
    lockedCustomFields = validateCustomFieldValues(lockedDefinitions, supplied);
    if (!lockedCustomFields) throw Object.assign(new Error(`Roster values for ${candidate.email} do not match the field schema.`), { status: 400 });
  }
  let accessCode, pathname;
  for (let attempt = 0; attempt < 5; attempt++) {
    accessCode = newAccessCode(); pathname = `${PREFIX}${accessCode}.json`;
    if (!await get(pathname, { access: 'private' })) break;
    if (attempt === 4) throw new Error('Could not generate a unique access code. Try again.');
  }
  const poolSnapshot = { id: pool.id, name: pool.name, questions: pool.questions };
  const test = { id: randomUUID(), poolId, poolName: pool.name, questionCount, timeLimitMinutes, customFields, candidate, lockedCustomFields, lockedCustomFieldKeys, acknowledgementRequired: true, accessCode, poolSnapshot, createdAt: new Date().toISOString() };
  await put(pathname, JSON.stringify(test), { access: 'private', contentType: 'application/json; charset=utf-8', addRandomSuffix: false });
  const { accessCode: _storedAccessCode, ...safe } = test;
  return { ...safe, accessTicket: accessTicket(test.id) };
}

export async function createRosterTests(input) {
  const roster = input?.roster;
  if (!Array.isArray(roster) || roster.length < 1 || roster.length > 500) throw Object.assign(new Error('Upload a roster containing 1 to 500 people.'), { status: 400 });
  const customFields = normalizeCustomFieldDefinitions(input.customFields);
  const emails = new Set();
  const employeeIds = new Set();
  for (const row of roster) {
    if (typeof row?.name !== 'string' || !row.name.trim() || row.name.trim().length > 120 || typeof row.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email.trim())) throw Object.assign(new Error('Roster rows need a full name and a valid work email.'), { status: 400 });
    const email = typeof row?.email === 'string' ? row.email.trim().toLowerCase() : '';
    if (!email || emails.has(email)) throw Object.assign(new Error('Roster email addresses must be valid and unique.'), { status: 400 });
    emails.add(email);
    const employeeId = typeof row.employeeId === 'string' ? row.employeeId.trim() : '';
    if (employeeId.length > 80 || (employeeId && employeeIds.has(employeeId.toLowerCase()))) throw Object.assign(new Error('Roster employee IDs must be unique and 80 characters or fewer.'), { status: 400 });
    if (employeeId) employeeIds.add(employeeId.toLowerCase());
    const supplied = row.customFields && typeof row.customFields === 'object' && !Array.isArray(row.customFields) ? row.customFields : {};
    const lockedDefinitions = customFields.filter(field => Object.hasOwn(supplied, field.key));
    if (lockedDefinitions.some(field => field.required && (supplied[field.key] === '' || supplied[field.key] === undefined || supplied[field.key] === null))) throw Object.assign(new Error(`Roster values for ${email} are missing a required detail.`), { status: 400 });
    if (!validateCustomFieldValues(lockedDefinitions.map(field => ({ ...field, required: false })), supplied)) throw Object.assign(new Error(`Roster values for ${email} do not match the field schema.`), { status: 400 });
  }
  const created = [];
  try {
    for (let index = 0; index < roster.length; index += 10) {
      const batch = await Promise.allSettled(roster.slice(index, index + 10).map(candidate => createTest({ ...input, candidate })));
      created.push(...batch.filter(result => result.status === 'fulfilled').map(result => result.value));
      const failure = batch.find(result => result.status === 'rejected');
      if (failure) throw failure.reason;
    }
  } catch (error) {
    for (const test of created) await deleteTest(test.id).catch(() => {});
    throw error;
  }
  return created;
}

export async function readTestById(id) {
  if (!id) return null;
  const row = (await allTests()).find(entry => entry.test.id === id);
  return row?.test || null;
}

async function snapshotPoolForTest(test, pool, pathname) {
  if (test.poolSnapshot) return test.poolSnapshot;
  const snapshot = { id: pool.id, name: pool.name, questions: pool.questions };
  test.poolSnapshot = snapshot;
  const targetPath = pathname || (test.accessCode ? `${PREFIX}${test.accessCode}.json` : null);
  if (targetPath) {
    await put(targetPath, JSON.stringify(test), {
      access: 'private', contentType: 'application/json; charset=utf-8', addRandomSuffix: false, allowOverwrite: true,
    });
  }
  return snapshot;
}

export async function resolveTicket(ticket) {
  const testId = verifyTicket(ticket);
  if (!testId) return null;
  const test = await readTestById(testId);
  if (!test) return null;
  const currentPool = test.poolSnapshot || await readPool(test.poolId);
  if (!currentPool) return null;
  const pool = await snapshotPoolForTest(test, currentPool);
  return {
    test: { id: test.id, poolId: test.poolId, questionCount: test.questionCount, timeLimitMinutes: test.timeLimitMinutes, customFields: test.customFields || [], candidate: test.candidate || null, lockedCustomFields: test.lockedCustomFields || {}, lockedCustomFieldKeys: test.lockedCustomFieldKeys || [] },
    pool: { id: pool.id, name: pool.name, questions: pool.questions.map(publicQuestion) },
  };
}

export async function resolveTicketSummary(ticket) {
  const testId = verifyTicket(ticket);
  if (!testId) return null;
  const test = await readTestById(testId);
  if (!test) return null;
  const currentPool = test.poolSnapshot || await readPool(test.poolId);
  if (!currentPool) return null;
  const pool = await snapshotPoolForTest(test, currentPool);
  const topics = [...new Set(pool.questions.map(question => question.topic))];
  const available = topics.map(topic => pool.questions.filter(question => question.topic === topic).length);
  const allocated = topics.map(() => 0);
  const standardTopics = ['Customer identity & privacy', 'Phishing & suspicious emails', 'Incident reporting & evidence care', 'Compliance & customer verification', 'Phone calls & social engineering', 'Customer-reported fraud & alerts', 'Email details & header checks', 'Payment instructions & record keeping', 'Branch & physical security', 'Passwords, devices & safe access'];
  const weights = [4, 4, 3, 3, 3, 2, 2, 2, 1, 1];
  for (let i = 0; i < test.questionCount; i++) {
    let pick = -1, priority = -1;
    topics.forEach((topic, index) => {
      const known = standardTopics.indexOf(topic);
      const weight = known < 0 ? 1 : weights[known];
      const score = weight / (allocated[index] + 1);
      if (allocated[index] < available[index] && score > priority) { pick = index; priority = score; }
    });
    if (pick < 0) break;
    allocated[pick]++;
  }
  return {
    test: { id: test.id, poolId: test.poolId, questionCount: test.questionCount, timeLimitMinutes: test.timeLimitMinutes, customFields: test.customFields || [], candidate: test.candidate || null, lockedCustomFields: test.lockedCustomFields || {}, lockedCustomFieldKeys: test.lockedCustomFieldKeys || [] },
    pool: { id: pool.id, name: pool.name, totalQuestions: pool.questions.length, coverage: topics.map((topic, index) => ({ topic, count: allocated[index] })).filter(item => item.count > 0) },
  };
}

export async function deleteTest(id) {
  const rows = await allTests();
  const match = rows.find(row => row.test.id === id);
  if (!match) return false;
  await del(match.blob.pathname);
  return true;
}

export async function testsForPool(poolId) {
  return (await allTests()).map(row => row.test).filter(test => test.poolId === poolId);
}

export async function snapshotTestsForPool(poolId) {
  const rows = (await allTests()).filter(row => row.test.poolId === poolId);
  const needsSnapshot = rows.some(row => !row.test.poolSnapshot);
  const pool = needsSnapshot ? await readPool(poolId) : null;
  if (!pool && needsSnapshot) {
    throw Object.assign(new Error('An older test link still needs this pool and its questions could not be preserved. Revoke that link before removing the pool.'), { status: 409 });
  }
  for (const { test, blob } of rows) {
    if (!test.poolSnapshot) await snapshotPoolForTest(test, pool, blob.pathname);
  }
  return rows.length;
}
