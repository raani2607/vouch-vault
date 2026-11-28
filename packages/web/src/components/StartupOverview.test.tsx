import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AllocationDonut } from "./StartupOverview";

describe("allocation chart rendering", () => {
  it("renders the allocation visualization as SVG markup", () => {
    const markup = renderToStaticMarkup(
      <AllocationDonut amounts={[25n, 25n, 25n, 25n]} total={100n} />,
    );
    expect(markup).toContain("<svg");
    expect(markup).toContain("<circle");
    expect(markup).not.toContain("&lt;svg");
    expect(markup).not.toContain("svg</");
  });
});
