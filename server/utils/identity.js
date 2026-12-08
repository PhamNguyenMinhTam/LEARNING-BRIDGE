const maxUnsignedBigInt = '18446744073709551615';

export function isDatabaseId(value) {
  return typeof value === 'string' && /^[1-9][0-9]{0,19}$/.test(value)
    && value === value.trim() && (value.length < maxUnsignedBigInt.length || value <= maxUnsignedBigInt);
}

export function isAccountRole(role) {
  return role === 'instructor' || role === 'admin';
}

export function isAuthenticatedUser(user) {
  return isDatabaseId(user?.id) && isAccountRole(user.role);
}
