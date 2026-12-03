import { AppLoader } from "@/components/ui/app-loader";
import { LineLoader } from "@/components/ui/line-loader";

interface LoadingSpinnerProps {
  className?: string;
  size?: "sm" | "md" | "lg";
  /** A page-level wait: the quiet Scorpio mark. Otherwise the small line loader. */
  fullPage?: boolean;
}

export function LoadingSpinner({ className, size = "md", fullPage = false }: LoadingSpinnerProps) {
  if (fullPage) return <AppLoader fullScreen={false} className={className} />;
  return <LineLoader size={size} className={className} />;
}
