
import {
  Activity,
  BookOpenCheck,
  ChevronDown,
  ClipboardCheck,
  Database,
  FileText,
  FileCheck2,
  Flame,
  Gauge,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldAlert,
  Users,
  X,
} from "lucide-react";

import { NAVIGATION } from "../utils/constants";
import { getInitials } from "../utils/formatters";
import { canAccessPage } from "../utils/permissions";

const ICONS = {
  LayoutDashboard,
  BookOpenCheck,
  FileText,
  FileCheck2,
  ClipboardCheck,
  Flame,
  Gauge,
  ShieldAlert,
  Users,
  Database,
  Activity,
  Settings,
};

export default function Sidebar({
  user,
  page,
  onNavigate,
  onLogout,
  mobileOpen,
  onClose,
}) {
  const visibleGroups = NAVIGATION
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        canAccessPage(user, item.key)
      ),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <>
      {mobileOpen && (
        <div className="scrim" onClick={onClose} />
      )}

      <aside className={`sidebar ${mobileOpen ? "open" : ""}`}>
        <div className="side-brand">
          <div className="brand-mark side-brand-logo">
            <img src="/images/SPINDO.jpeg" alt="SPINDO" />
          </div>

          <div>
            <b>HSE <span>SPINDO 5</span></b>
            <small>HEALTH · SAFETY · ENVIRONMENT</small>
          </div>

          <button className="close-side" onClick={onClose}>
            <X />
          </button>
        </div>

        <div className="workspace">
          <div className="workspace-dot" />
          <div>
            <b>HSE Department</b>
            <small>Workspace</small>
          </div>
          <ChevronDown size={15} />
        </div>

        <nav>
          {visibleGroups.map((group) => (
            <div className="nav-group" key={group.group}>
              <div className="nav-label">{group.group}</div>

              {group.items.map((item) => {
                const Icon = ICONS[item.icon];

                return (
                  <button
                    key={item.key}
                    className={`nav-item ${
                      page === item.key ? "selected" : ""
                    }`}
                    onClick={() => {
                      onNavigate(item.key);
                      onClose();
                    }}
                  >
                    {Icon && <Icon size={18} />}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon">
              <BookOpenCheck size={18} />
            </div>
            <b>Need assistance?</b>
            <p>
              Hubungi administrator sistem jika membutuhkan bantuan.
            </p>
          </div>

          <div className="profile">
            <div className="avatar">
              {getInitials(user?.full_name || user?.username)}
            </div>

            <div className="profile-info">
              <b>{user?.full_name || user?.username}</b>
              <small>{user?.role || "USER"}</small>
            </div>

            <button title="Logout" onClick={onLogout}>
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
