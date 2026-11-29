export function hasPermission(userPermissions: readonly string[], required: string): boolean {
  return userPermissions.includes(required);
}

export function hasAllPermissions(
  userPermissions: readonly string[],
  required: readonly string[],
): boolean {
  return required.every((perm) => userPermissions.includes(perm));
}

export function hasAnyPermission(
  userPermissions: readonly string[],
  candidates: readonly string[],
): boolean {
  return candidates.some((perm) => userPermissions.includes(perm));
}
