
import { Bell, Menu, Search } from "lucide-react";
import { MODULE_CONFIG } from "../utils/constants";
import { getInitials } from "../utils/formatters";

export default function Header({ user, page, onMenuClick }) {
  const title =
    page === "dashboard"
      ? "Dashboard"
      : page === "users"
      ? "User Management"
      : page === "master"
      ? "Master Data"
      : page === "audit"
      ? "Audit Logs"
      : page === "auditDocuments"
      ? "Audit Document"
      : page === "settings"
      ? "Settings"
      : MODULE_CONFIG[page]?.title || "HSE V2";

  return (
    <header className="topbar">
      <button className="menu-btn" onClick={onMenuClick}>
        <Menu />
      </button>

      <div className="breadcrumb">
        HSE SPINDO 5 <span>/</span> <b>{title}</b>
      </div>

      <div className="top-actions">
        <div className="searchbox">
          <Search size={16} />
          <input placeholder="Search..." />
        </div>

        <button className="icon-btn" title="Notifications">
          <Bell size={18} />
        </button>

        <div className="top-avatar">
          {getInitials(user?.full_name || user?.username)}
        </div>
      </div>
    </header>
  );
}
