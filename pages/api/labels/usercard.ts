/**
 * POST /api/labels/usercard — preview PDF of a card layout with a sample user
 *
 * The cards of real users come from GET /api/report/userlabels.
 */

import { renderUserCards } from "@/lib/labels/renderUserCards";
import { parseUserCard } from "@/lib/labels/userCard";
import type { NextApiRequest, NextApiResponse } from "next";

// Id 0 never exists, so the preview shows the placeholder photo
const SAMPLE_USER = {
  id: 0,
  firstName: "Mia",
  lastName: "Beispiel",
  schoolGrade: "3a",
  schoolTeacherName: "Frau Muster",
  eMail: "mia@example.org",
  active: true,
};

export default async function handle(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  if (req.method !== "POST") {
    return res.status(405).end(`${req.method} Not Allowed`);
  }

  try {
    const layout = parseUserCard(req.body);
    if (!layout) {
      return res.status(400).json({ error: "Invalid user card layout" });
    }

    const pdf = await renderUserCards([SAMPLE_USER], layout);
    res.writeHead(200, {
      "Content-Type": "application/pdf",
      "Content-Disposition": "inline",
    });
    pdf.pipe(res);
  } catch (error) {
    console.error("Error in user card preview:", error);
    return res.status(500).json({ error: "Internal server error" });
  }
}
