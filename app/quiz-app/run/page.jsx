import { Suspense } from "react";
import QuizClient from "./QuizClient";
import { getPracticeTopics } from "../../../lib/practice-topics-server";

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <Suspense fallback={<div style={{ padding: 40 }}>Lade Quiz…</div>}>
      <QuizClient practiceTopics={getPracticeTopics()} />
    </Suspense>
  );
}
