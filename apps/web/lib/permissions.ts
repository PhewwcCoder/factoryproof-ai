export function canWrite(role: string) {
  return role === 'administrator' || role === 'compliance_officer';
}

export function canReview(role: string) {
  return role === 'administrator' || role === 'reviewer';
}
