import { cn } from "@/lib/utils";

interface CardProps {
  children: React.ReactNode;
  className?: string;
  title?: string;
  description?: string;
}

export function Card({ children, className, title, description }: CardProps) {
  return (
    <div
      className={cn(
        "rounded-xl border border-stage-border bg-stage-card p-6 shadow-lg",
        className
      )}
    >
      {title && (
        <div className="mb-4">
          <h3 className="text-lg font-semibold text-white">{title}</h3>
          {description && (
            <p className="mt-1 text-sm text-gray-400">{description}</p>
          )}
        </div>
      )}
      {children}
    </div>
  );
}

interface StatProps {
  label: string;
  value: string | number;
  subtext?: string;
  trend?: "up" | "down" | "neutral";
}

export function Stat({ label, value, subtext, trend }: StatProps) {
  return (
    <div className="rounded-lg bg-stage-dark/50 p-4">
      <p className="text-sm text-gray-400">{label}</p>
      <p className="mt-1 text-2xl font-bold text-white">{value}</p>
      {subtext && (
        <p
          className={cn(
            "mt-1 text-xs",
            trend === "up" && "text-emerald-400",
            trend === "down" && "text-amber-400",
            trend === "neutral" && "text-gray-500"
          )}
        >
          {subtext}
        </p>
      )}
    </div>
  );
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}

export function Button({
  children,
  className,
  variant = "primary",
  size = "md",
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all disabled:opacity-50",
        variant === "primary" &&
          "bg-gradient-to-r from-choir-600 to-choir-500 text-white hover:from-choir-500 hover:to-choir-400 shadow-lg shadow-choir-900/30",
        variant === "secondary" &&
          "border border-stage-border bg-stage-card text-white hover:bg-stage-border",
        variant === "ghost" && "text-gray-300 hover:bg-stage-card hover:text-white",
        variant === "danger" && "bg-red-600/20 text-red-400 hover:bg-red-600/30",
        size === "sm" && "px-3 py-1.5 text-sm",
        size === "md" && "px-4 py-2 text-sm",
        size === "lg" && "px-6 py-3 text-base",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
