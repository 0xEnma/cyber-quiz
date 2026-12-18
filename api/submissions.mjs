import { errorResponse, json, methodNotAllowed, readJson } from './_lib/http.mjs';
import { gradeSubmission } from './_lib/grading.mjs';
import { saveSubmission, validSubmission } from './_lib/submissions.mjs';
import { readTestById } from './_lib/tests.mjs';
import { readPool } from './_lib/pools.mjs';
import { validateCustomFieldValues } from './_lib/custom-fields.mjs';

export async function POST(request) {
  try {
    const record = await readJson(request);
    if (!validSubmission(record)) return json({ error: 'Submission is incomplete or invalid.' }, 400);
    const test = await readTestById(record.testId);
    if (test?.acknowledgementRequired && record.acknowledged !== true) return json({ error: 'Please confirm the assessment acknowledgement before submitting.' }, 400);
    if (test?.candidate && (record.name !== test.candidate.name || record.email !== test.candidate.email)) return json({ error: 'Candidate details do not match this roster link.' }, 400);
    const customFieldDefinitions = test?.customFields || [];
    const customFieldValues = validateCustomFieldValues(customFieldDefinitions, record.customFields || {});
    if (!customFieldValues) return json({ error: 'One or more additional details are invalid. Please review the fields and try again.' }, 400);
    for (const key of test?.lockedCustomFieldKeys || []) {
      if (Object.hasOwn(test.lockedCustomFields || {}, key)) {
        if (JSON.stringify(customFieldValues[key]) !== JSON.stringify(test.lockedCustomFields[key])) return json({ error: 'A roster-locked detail was changed.' }, 400);
      } else if (Object.hasOwn(customFieldValues, key)) return json({ error: 'A roster-locked detail was changed.' }, 400);
    }
    const pool = test && (test.poolSnapshot || await readPool(test.poolId));
    const allowedIds = new Set((pool?.questions || []).map(question => String(question.id)));
    const submittedIds = record.responses.map(response => String(response.questionId));
    if (!test || !pool || test.poolId !== record.poolId || test.poolName !== record.testCategory || record.responses.length !== test.questionCount || submittedIds.some(id => !allowedIds.has(id)) || new Set(submittedIds).size !== submittedIds.length) return json({ error: 'Submission does not match an active test link.' }, 400);
    const grade = gradeSubmission(record, pool);
    if (!grade) return json({ error: 'Submission answers are invalid.' }, 400);
    const savedRecord = {
      submissionId: record.submissionId,
      testId: test.id,
      poolId: test.poolId,
      poolName: test.poolName,
      testCategory: test.poolName,
      startedAt: record.startedAt,
      completedAt: record.completedAt,
      durationSeconds: record.durationSeconds,
      status: record.timedOut ? 'Timed out - auto-submitted' : 'Submitted',
      name: record.name,
      department: record.department || 'Not collected',
      branch: record.branch || 'Not collected',
      email: record.email,
      employeeId: test.candidate?.employeeId || '',
      acknowledged: record.acknowledged,
      customFields: customFieldValues,
      customFieldDefinitions,
      score: grade.score,
      scoreOutOf: test.questionCount,
      percent: Math.round(grade.score / test.questionCount * 100),
      responses: grade.responses,
    };
    await saveSubmission(savedRecord);
    return json({ ok: true }, 201);
  } catch (error) {
    if (error?.status) return errorResponse(error);
    if (error?.statusCode === 409 || error?.code === 'BLOB_ALREADY_EXISTS') return json({ error: 'This submission was already recorded.' }, 409);
    return errorResponse(error);
  }
}

export function GET() { return methodNotAllowed('POST'); }
export function PUT() { return methodNotAllowed('POST'); }
export function DELETE() { return methodNotAllowed('POST'); }
