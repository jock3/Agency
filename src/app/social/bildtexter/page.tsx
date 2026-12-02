import { aiEnabled } from "@/lib/audit/ai";
import ImageTextTool from "./ImageTextTool";

export default function ImageTextPage() {
  return (
    <main className="max-w-7xl w-full mx-auto px-6 py-8">
      <ImageTextTool aiOn={aiEnabled()} />
    </main>
  );
}
