import styles from "@/components/warm-ups/warm-ups.module.css";
import { LessonsFrame } from "@/components/lessons/lessons-ui";

export default function ResourcesLayout({ children }: { children: React.ReactNode }) {
  return (
    <LessonsFrame>
      <div className={styles.resources}>{children}</div>
    </LessonsFrame>
  );
}
