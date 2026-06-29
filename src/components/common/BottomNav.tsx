import { Link, useLocation } from "react-router-dom";
import { Home, Map, PlusCircle, BarChart3, User } from "lucide-react";

export default function BottomNav() {
  const location = useLocation();
  const currentPath = location.pathname;

  const navItems = [
    { path: "/", icon: Home, label: "Home" },
    { path: "/explore", icon: Map, label: "Explore" },
    { path: "/new-report", icon: PlusCircle, label: "Report", highlight: true },
    { path: "/analytics", icon: BarChart3, label: "Stats" },
    { path: "/profile", icon: User, label: "Profile" },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-slate-100 pb-safe shadow-[0_-4px_24px_rgba(15,23,42,0.04)] z-[400]">
      <div className="flex justify-around items-center h-16 max-w-lg mx-auto px-4">
        {navItems.map(({ path, icon: Icon, label, highlight }) => {
          const isActive = currentPath === path || (path !== "/" && currentPath.startsWith(path));
          return (
            <Link
              key={path}
              to={path}
              id={`nav-${label.toLowerCase()}`}
              className={`flex flex-col items-center justify-center transition-all ${
                highlight
                  ? "-mt-10 scale-110 active:scale-95"
                  : "w-12 h-12 rounded-xl active:bg-slate-50"
              }`}
            >
              {highlight ? (
                <div className="flex flex-col items-center">
                  <div className="bg-indigo-600 hover:bg-indigo-700 text-white p-3 rounded-full shadow-lg shadow-indigo-600/30 transition-colors">
                    <Icon size={24} className="stroke-[2.5]" />
                  </div>
                  <span className="text-[10px] font-semibold text-indigo-600 mt-1">{label}</span>
                </div>
              ) : (
                <div className="flex flex-col items-center">
                  <Icon
                    size={20}
                    className={`transition-colors duration-200 ${
                      isActive ? "text-indigo-600 stroke-[2.5]" : "text-slate-400 hover:text-slate-600 stroke-[2]"
                    }`}
                  />
                  <span
                    className={`text-[10px] font-medium mt-1 transition-colors duration-200 ${
                      isActive ? "text-indigo-600 font-bold" : "text-slate-400 font-medium"
                    }`}
                  >
                    {label}
                  </span>
                </div>
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
