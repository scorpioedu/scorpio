import { activeProviderInfo, usd } from "@/lib/ai/provider-info";
import { exampleRequests, usageExample, usageProfiles } from "@/lib/ai/usage-example";

const provider = activeProviderInfo();
const sizes = [10, 50, 100, 250];
const profile = usageProfiles[1];

/** Render the amounts and bars from the same scenarios, including on paper and small screens. */
export default function CostComparisonChart() {
  return (
    <section className="min-w-0 space-y-4">
      <h3 className="text-lg font-semibold tracking-tight">Example monthly AI costs</h3>
      <p className="text-sm leading-relaxed text-muted-foreground">
        Each student makes {exampleRequests} requests per month with {profile.input} input and{" "}
        {profile.output} output tokens each. The table compares {provider.model} usage before
        network credit with two hypothetical flat rates of $5 and $12 per student.
      </p>
      <div className="space-y-6">
        {provider.schedule.map((rate) => {
          const peak = usageExample(rate, sizes[sizes.length - 1]).gross;
          return (
            <table
              key={rate.period}
              className="w-full table-fixed text-right text-sm tabular-nums max-sm:text-xs"
            >
              <caption className="pb-2 text-left text-sm font-semibold">{rate.period}</caption>
              <thead className="text-muted-foreground">
                <tr className="border-b">
                  <th scope="col" className="w-1/4 py-2 text-left font-medium">
                    Students
                  </th>
                  <th scope="col" className="w-[29%] font-medium">
                    Scorpio
                  </th>
                  <th scope="col" className="font-medium">
                    $5 flat
                  </th>
                  <th scope="col" className="font-medium">
                    $12 flat
                  </th>
                </tr>
              </thead>
              <tbody>
                {sizes.map((students) => {
                  const cost = usageExample(rate, students);
                  return (
                    <tr key={students} className="border-b">
                      <th scope="row" className="py-3 text-left font-medium">
                        {students}
                      </th>
                      <td className="relative font-medium text-accent-foreground">
                        <span
                          aria-hidden
                          className="absolute inset-y-1.5 right-0 rounded-sm bg-accent-foreground/10 print:hidden"
                          style={{ width: (100 * cost.gross) / peak + "%" }}
                        />
                        {usd(cost.gross)}
                      </td>
                      <td>${students * 5}</td>
                      <td>${students * 12}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        Shading shows the relative AI usage cost within each period. Longer requests or responses
        cost more.
      </p>
    </section>
  );
}
