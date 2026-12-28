import {
  countUser,
  getAllUsersBySchoolGrade,
  getAllUsersOrderById,
  getUser,
  getUsersInIdRange,
  getUsersInIdRangeForSchoolgrade,
} from "@/entities/user";
import { renderUserCards } from "@/lib/labels/renderUserCards";
import { DEFAULT_USER_CARD, parseUserCard } from "@/lib/labels/userCard";
import type { NextApiRequest, NextApiResponse } from "next";

import { prisma } from "@/entities/db";
import { parseIdParam, parseIntegerParam } from "@/lib/utils/apiValidation";

// =============================================================================
// API Handler
// =============================================================================
export default async function handle(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  switch (req.method) {
    case "GET":
      console.log("Printing user labels via API");
      try {
        // Reject malformed numeric params up front (NaN would otherwise reach
        // Prisma or silently slice the wrong range).
        const numericParams = ["start", "end", "startId", "endId"] as const;
        for (const key of numericParams) {
          if (key in req.query && parseIntegerParam(req.query[key]) === null) {
            return res
              .status(400)
              .json({ data: `ERROR: Invalid value for "${key}"` });
          }
        }
        if ("id" in req.query && parseIdParam(req.query.id) === null) {
          return res.status(400).json({ data: 'ERROR: Invalid value for "id"' });
        }
        if (
          "schoolGrade" in req.query &&
          typeof req.query.schoolGrade !== "string"
        ) {
          return res
            .status(400)
            .json({ data: 'ERROR: Invalid value for "schoolGrade"' });
        }

        // Card layout from the editor as JSON; without it the default card
        let layout = DEFAULT_USER_CARD;
        if ("layout" in req.query) {
          let parsed = null;
          try {
            parsed = parseUserCard(JSON.parse(req.query.layout as string));
          } catch {
            // answered below
          }
          if (!parsed) {
            return res
              .status(400)
              .json({ data: 'ERROR: Invalid value for "layout"' });
          }
          layout = parsed;
        }

        // Ways to call:
        // - ids: comma separated list of user IDs (used by the card page)
        // - start & end: for last created users ordered by ID (with optional schoolGrade filter)
        // - startId & endId: for users in ID range (with optional schoolGrade filter)
        // - id: specific single user
        // - (no params): all users
        let printableUsers;

        if ("ids" in req.query) {
          const ids = String(req.query.ids).split(",").map(parseIdParam);
          if (ids.includes(null)) {
            return res
              .status(400)
              .json({ data: 'ERROR: Invalid value for "ids"' });
          }
          const wanted = new Set(ids);
          const users = (await getAllUsersOrderById(prisma)) ?? [];
          printableUsers = users.filter((u) => wanted.has(u.id));
        } else if ("start" in req.query || "schoolGrade" in req.query) {
          // Filter by school grade and/or slice by position
          const users =
            "schoolGrade" in req.query
              ? ((await getAllUsersBySchoolGrade(
                  prisma,
                  req.query.schoolGrade as string,
                )) as any)
              : await getAllUsersOrderById(prisma);

          // Slice by start/end if provided
          if ("start" in req.query && "end" in req.query) {
            const start = parseIntegerParam(req.query.start)!;
            const end = parseIntegerParam(req.query.end)!;
            printableUsers = users.slice(start, end);
          } else {
            printableUsers = users;
          }
          console.log(
            "Printing labels for users (by grade/slice), count:",
            printableUsers?.length,
          );
        } else if ("startId" in req.query || "endId" in req.query) {
          // Filter by user ID range (with optional schoolGrade)
          let startId =
            "startId" in req.query
              ? parseIntegerParam(req.query.startId)!
              : 0;
          let endId =
            "endId" in req.query
              ? parseIntegerParam(req.query.endId)!
              : await countUser(prisma);

          // Swap if user mixed up start and end
          if (startId > endId) {
            console.log("Swapping startId and endId (were reversed)");
            const temp = endId;
            endId = startId;
            startId = temp;
          }

          printableUsers =
            "schoolGrade" in req.query
              ? ((await getUsersInIdRangeForSchoolgrade(
                  prisma,
                  startId,
                  endId,
                  req.query.schoolGrade as string,
                )) as any)
              : await getUsersInIdRange(prisma, startId, endId);

          console.log(
            "Printing labels for users (by ID range):",
            startId,
            "to",
            endId,
            "count:",
            printableUsers?.length,
          );
        } else if ("id" in req.query) {
          // Single user by ID
          printableUsers = new Array<any>();
          const user = await getUser(prisma, parseIdParam(req.query.id)!);
          if (user) {
            printableUsers.push(user);
          }
          console.log("Printing label for single user ID:", req.query.id);
        } else {
          // Default: print all users
          printableUsers = await getAllUsersOrderById(prisma);
          console.log(
            "Printing labels for all users, count:",
            printableUsers?.length,
          );
        }

        // Validate we have users to print
        if (!printableUsers) {
          return res.status(400).json({ data: "ERROR: Users not found" });
        }

        if (printableUsers.length === 0 || printableUsers[0] == null) {
          return res
            .status(400)
            .json({ data: "ERROR: No users match search criteria" });
        }

        // Generate and return PDF
        const labels = await renderUserCards(printableUsers, layout);
        res.writeHead(200, {
          "Content-Type": "application/pdf",
        });
        labels.pipe(res);
      } catch (error) {
        console.error("Error generating user labels:", error);
        res.status(400).json({ data: "ERROR: " + error });
      }
      break;

    default:
      res.status(405).end(`${req.method} Not Allowed`);
      break;
  }
}
