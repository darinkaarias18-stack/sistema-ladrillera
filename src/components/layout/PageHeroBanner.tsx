import React from "react";

interface PageHeroBannerProps {
  badge?: string;
  badgeIcon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeroBanner({
  badge,
  badgeIcon,
  title,
  description,
  actions,
  className = "",
}: PageHeroBannerProps) {
  return (
    <div
      className={`flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-r from-orange-600 via-amber-600 to-amber-700 p-6 rounded-2xl text-white shadow-lg relative overflow-hidden ${className}`.trim()}
    >
      <div className="relative z-10 space-y-1">
        {badge && (
          <div className="inline-flex items-center space-x-2 bg-white/20 backdrop-blur-xs px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider">
            {badgeIcon && <span className="text-amber-200 flex items-center">{badgeIcon}</span>}
            <span>{badge}</span>
          </div>
        )}
        <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="text-amber-100 text-sm max-w-3xl">{description}</p>}
      </div>

      {actions && <div className="relative z-10 flex flex-wrap items-center gap-3">{actions}</div>}
    </div>
  );
}
