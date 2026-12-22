
export function isAdmin(user) {
  return user?.role === "ADMIN";
}

export function canManageUsers(user) {
  return isAdmin(user);
}

export function canManageMasterData(user) {
  return isAdmin(user);
}

export function canViewAuditLogs(user) {
  return isAdmin(user);
}

export function canAccessPage(user, page) {
  const adminPages = ["users", "master", "audit", "settings"];

  if (adminPages.includes(page)) {
    return isAdmin(user);
  }

  return true;
}

