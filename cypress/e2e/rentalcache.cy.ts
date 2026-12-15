/// <reference types="cypress" />

// GET /api/rental is polled every second by the rental screens, the scan page
// and the kiosk. The server answers "304 Not Modified" (no queries, no body)
// while the database is unchanged, and a full 200 with a new ETag as soon as
// anything was committed - by the app or by any other process.
//
// The ETag also contains a one-minute time bucket (remainingDays depends on
// "now"), so each test first avoids running across a minute boundary.
describe("Rental summary caching (ETag / 304)", () => {
  const API = "/api";

  let users: Record<string, number>;
  let books: Record<string, number>;

  beforeEach(() => {
    cy.resetAndSeed();
    cy.task("seedScenario", "batch").then((ids: any) => {
      users = ids.userIdByLastName;
      books = ids.bookIdByLabel;
    });
    cy.session("user-session", () => {
      cy.login();
    });
    cy.then(() => {
      const second = new Date().getSeconds();
      if (second >= 56) cy.wait((61 - second) * 1000);
    });
  });

  after(() => {
    cy.clearDatabase();
  });

  const summary = (etag?: string) =>
    cy.request({
      url: `${API}/rental`,
      headers: etag ? { "If-None-Match": etag } : {},
      failOnStatusCode: false,
    });

  it("sends an ETag and must be revalidated by clients", () => {
    summary().then((res) => {
      expect(res.status).to.eq(200);
      expect(res.headers["etag"], "etag").to.be.a("string").and.not.be.empty;
      expect(res.headers["cache-control"]).to.contain("no-cache");
      expect(res.body.users, "users").to.be.an("array");
      expect(res.body.books, "books").to.be.an("array");
      expect(res.body.rentals, "rentals").to.be.an("array");
    });
  });

  it("answers 304 without a body while nothing changed", () => {
    summary().then((first) => {
      const etag = first.headers["etag"] as string;
      summary(etag).then((second) => {
        expect(second.status).to.eq(304);
        expect(second.body).to.eq("");
        expect(second.headers["etag"]).to.eq(etag);
      });
    });
  });

  it("answers a full 200 when the client sends an unknown ETag", () => {
    summary('W/"does-not-exist"').then((res) => {
      expect(res.status).to.eq(200);
      expect(res.body.books).to.be.an("array");
    });
  });

  it("returns a new ETag and the new data after a book was rented", () => {
    summary().then((first) => {
      const etag = first.headers["etag"] as string;
      expect(
        first.body.rentals.some((r: any) => r.id === books.freeBook),
      ).to.eq(false);

      cy.request({
        method: "POST",
        url: `${API}/book/${books.freeBook}/user/${users.Scnalpha}`,
      })
        .its("status")
        .should("eq", 200);

      summary(etag).then((second) => {
        expect(second.status).to.eq(200);
        expect(second.headers["etag"]).to.not.eq(etag);
        expect(
          second.body.rentals.some(
            (r: any) => r.id === books.freeBook && r.userid === users.Scnalpha,
          ),
        ).to.eq(true);

        // and it settles again: the new ETag is answered with 304
        summary(second.headers["etag"] as string)
          .its("status")
          .should("eq", 304);
      });
    });
  });

  it("notices changes made outside the app (another database connection)", () => {
    summary().then((first) => {
      const etag = first.headers["etag"] as string;

      // the test task writes through its own Prisma connection, like
      // sqlite-web or an import script would
      cy.resetAndSeed();

      summary(etag).then((second) => {
        expect(second.status).to.eq(200);
        expect(second.headers["etag"]).to.not.eq(etag);
        // the batch scenario added books; resetAndSeed() removed them again
        expect(second.body.books.length).to.be.lessThan(
          first.body.books.length,
        );
      });
    });
  });
});
