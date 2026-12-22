/// <reference types="cypress" />

// GET /api/rental is polled every second. While the database is unchanged it
// must answer 304 without a body; after any write the ETag must change.
describe("Rental polling cache (API)", () => {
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
  });

  after(() => {
    cy.clearDatabase();
  });

  const getRental = (etag?: string) =>
    cy.request({
      url: "/api/rental",
      headers: etag ? { "If-None-Match": etag } : {},
      failOnStatusCode: false,
    });

  it("sends an ETag and answers 304 without a body while nothing changed", () => {
    getRental().then((first) => {
      expect(first.status).to.eq(200);
      expect(first.headers.etag).to.be.a("string");
      expect(first.body.books).to.be.an("array");

      getRental(first.headers.etag as string).then((second) => {
        expect(second.status).to.eq(304);
        expect(second.body).to.be.oneOf(["", null, undefined]);
      });
    });
  });

  it("sends the full body for an unknown ETag", () => {
    getRental('W/"unknown"').then((res) => {
      expect(res.status).to.eq(200);
      expect(res.body.users).to.be.an("array");
    });
  });

  it("changes the ETag after a rental", () => {
    getRental().then((before) => {
      cy.request({
        method: "POST",
        url: `/api/book/${books.freeBook}/user/${users.Scnalpha}`,
      })
        .its("status")
        .should("eq", 200);

      getRental(before.headers.etag as string).then((after) => {
        expect(after.status).to.eq(200);
        expect(after.headers.etag).to.not.eq(before.headers.etag);
        expect(
          after.body.rentals.some((r: any) => r.id === books.freeBook),
        ).to.eq(true);
      });
    });
  });
});
