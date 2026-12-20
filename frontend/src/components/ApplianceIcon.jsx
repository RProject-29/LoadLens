/**
 * Custom warm SVG icons for Indian winter home appliances so any age group
 * immediately recognizes each device at a glance.
 */
export default function ApplianceIcon({ name = "", className = "h-7 w-7" }) {
  const lower = name.toLowerCase();

  if (lower.includes("geyser") || lower.includes("water")) {
    return (
      <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
        <rect x="8" y="4" width="20" height="24" rx="6" fill="#FFEDD5" stroke="#EA580C" strokeWidth="2.2" />
        <circle cx="18" cy="14" r="4" fill="#FB923C" />
        <path d="M13 28v4M23 28v4" stroke="#EA580C" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M16 14.5c0 1.4 2 3 2 3s2-1.6 2-3a2 2 0 1 0-4 0Z" fill="#FFF7ED" />
      </svg>
    );
  }

  if (lower.includes("heater") || lower.includes("warm")) {
    return (
      <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
        <rect x="5" y="8" width="26" height="20" rx="5" fill="#FEE2E2" stroke="#DC2626" strokeWidth="2.2" />
        <path d="M11 13v10M18 13v10M25 13v10" stroke="#EF4444" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M11 31h14" stroke="#991B1B" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  if (lower.includes("kettle") || lower.includes("tea") || lower.includes("coffee")) {
    return (
      <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
        <path d="M9 12h15l2 16H7l2-16Z" fill="#FEF3C7" stroke="#D97706" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M24 14h3.5a3.5 3.5 0 0 1 0 7H25" stroke="#D97706" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M11 12c0-2.8 2.4-5 5.5-5s5.5 2.2 5.5 5" stroke="#B45309" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M7 30h19" stroke="#92400E" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }

  if (lower.includes("induction") || lower.includes("cook") || lower.includes("toaster") || lower.includes("microwave")) {
    return (
      <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
        <rect x="4" y="11" width="28" height="17" rx="4" fill="#E0F2FE" stroke="#0284C7" strokeWidth="2.2" />
        <circle cx="18" cy="19" r="5" fill="#BAE6FD" stroke="#0369A1" strokeWidth="2" />
        <circle cx="18" cy="19" r="1.8" fill="#0284C7" />
      </svg>
    );
  }

  if (lower.includes("wash")) {
    return (
      <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
        <rect x="6" y="4" width="24" height="28" rx="4" fill="#DCFCE7" stroke="#16A34A" strokeWidth="2.2" />
        <circle cx="18" cy="20" r="6" fill="#BBF7D0" stroke="#15803D" strokeWidth="2" />
        <circle cx="12" cy="9" r="1.4" fill="#15803D" />
        <circle cx="17" cy="9" r="1.4" fill="#15803D" />
      </svg>
    );
  }

  if (lower.includes("dryer") || lower.includes("hair")) {
    return (
      <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
        <path d="M6 12h17a5 5 0 0 1 0 10H6V12Z" fill="#FCE7F3" stroke="#DB2777" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M18 22l-2 9h4l2-9" fill="#FBCFE8" stroke="#DB2777" strokeWidth="2" strokeLinejoin="round" />
        <path d="M27 14l4-2M27 17h5M27 20l4 2" stroke="#F472B6" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  // Default warm plug / immersion rod icon
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <rect x="7" y="7" width="22" height="22" rx="6" fill="#FEF3C7" stroke="#EA580C" strokeWidth="2.2" />
      <path d="M19 11l-5 8h5l-2 6 6-8h-5l1-6Z" fill="#EA580C" />
    </svg>
  );
}
