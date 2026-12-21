/**
 * Demo data: three leads that should clearly land as HOT, WARM and COLD.
 * Idempotent (upsert by email). If ANTHROPIC_API_KEY is set, each lead is analysed too.
 *   npm run db:seed
 */
import { PrismaClient } from "@prisma/client";
import { analyzeLeadWithAI } from "../src/server/modules/analysis/ai-client";
import { categoryRank } from "../src/server/modules/leads/rules";

const prisma = new PrismaClient();

const LEADS = [
  {
    name: "Farhana Ahmed",
    email: "farhana@northwind-logistics.example",
    phone: "+880 1711 000000",
    company: "Northwind Logistics",
    message:
      "I'm the COO. We need a CRM for 40 sales reps, budget is approved for this quarter and we want to go live by March. Can you send pricing and book a demo this week?",
  },
  {
    name: "David Chen",
    email: "david.chen@brightpath.example",
    phone: null,
    company: "BrightPath Studio",
    message:
      "Hi, we're a small design agency looking at different tools to manage client enquiries. Could you tell me a bit more about what your product does?",
  },
  {
    name: "Sam Rivera",
    email: "sam.rivera@mail.example",
    phone: null,
    company: null,
    message: "Hello, I'm a final-year student. Are you hiring interns this summer?",
  },
];

async function main() {
  const apiKey = process.env.ANTHROPIC_API_KEY || undefined;
  const model = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";

  for (const data of LEADS) {
    const lead = await prisma.lead.upsert({ where: { email: data.email }, update: data, create: data });

    if (!apiKey) {
      console.log(`seeded ${lead.name} (no ANTHROPIC_API_KEY: analysis left pending)`);
      continue;
    }

    const result = await analyzeLeadWithAI(lead, { apiKey, model });
    if (result.ok) {
      const { analysis } = result;
      await prisma.lead.update({
        where: { id: lead.id },
        data: {
          category: analysis.category,
          categoryRank: categoryRank(analysis.category),
          aiSummary: analysis.summary,
          aiNextAction: analysis.nextAction,
          aiRaw: JSON.stringify({ ...analysis, model: result.model }),
          analysisStatus: "COMPLETED",
          analysisError: null,
          analyzedAt: new Date(),
        },
      });
      console.log(`seeded ${lead.name} -> ${analysis.category}`);
    } else {
      await prisma.lead.update({
        where: { id: lead.id },
        data: { analysisStatus: "FAILED", analysisError: result.error },
      });
      console.log(`seeded ${lead.name} (analysis failed: ${result.error})`);
    }
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
