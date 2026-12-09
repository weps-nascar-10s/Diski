import type { RecognizedDisk } from '../recognition';
import { validateStatValue } from './statValidator';
import type { ValidationIssue, ValidationStatus } from './validationTypes';

export interface DiskValidationResult {
  status: ValidationStatus;
  issues: ValidationIssue[];
}

export function validateRecognizedDisk(rec: RecognizedDisk): DiskValidationResult {
  const issues: ValidationIssue[] = [];
  if (!rec.detected || !rec.disk) {
    issues.push({ code: 'V-DISK-001', message: '디스크를 확정할 수 없습니다.' });
    return { status: 'NEEDS_REVIEW', issues };
  }

  let hasInvalid = false;
  let hasUnknown = false;
  let needsReview = rec.needsReview;

  for (const sub of rec.substats) {
    const result = validateStatValue(sub.id, sub.value, null);
    if (result.status === 'INVALID') {
      hasInvalid = true;
      issues.push({
        code: 'V-STAT-001',
        message: `${sub.label} ${sub.value}은(는) 실제 가능한 수치가 아닙니다.`,
        field: sub.id,
      });
    } else if (result.status === 'UNKNOWN') {
      hasUnknown = true;
      issues.push({
        code: 'V-STAT-002',
        message: `${sub.label} 검증 규칙이 없습니다.`,
        field: sub.id,
      });
    } else if (sub.needsReview || sub.confidence < 0.78) {
      needsReview = true;
    }
  }

  if (hasInvalid) return { status: 'INVALID', issues };
  if (hasUnknown) return { status: 'UNKNOWN', issues };
  if (needsReview || rec.confidence.overall < 0.72) return { status: 'NEEDS_REVIEW', issues };
  return { status: 'VALID', issues };
}
