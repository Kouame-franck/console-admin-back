import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { fetchAccesDemo } from "../lib/sschoolSync.js";

// Liste, côté console, de toutes les personnes ayant demandé l'accès au compte test s-school
// (voir POST /api/public/demo/acceder). Authentifié comme le reste de la console — ce n'est
// pas une donnée publique.
const router = Router();

router.get("/", async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const parPage = Math.min(100, Number(req.query.parPage) || 25);

  const [leads, total] = await Promise.all([
    prisma.demoLead.findMany({
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * parPage,
      take: parPage,
    }),
    prisma.demoLead.count(),
  ]);

  // Connexions réelles, tenues par sschool. S'il ne répond pas, la liste s'affiche quand même.
  const suivi = await fetchAccesDemo(leads.map((l) => l.id)).catch((err) => {
    console.error(err.message);
    return null;
  });
  const parReference = new Map((suivi ?? []).map((a) => [a.reference, a]));

  res.json({
    leads: leads.map((l) => ({ ...l, acces: parReference.get(String(l.id)) ?? null })),
    suiviIndisponible: suivi === null,
    total,
    page,
    parPage,
  });
});

export default router;
