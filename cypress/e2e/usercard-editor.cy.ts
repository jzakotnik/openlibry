import { DEFAULT_USER_CARD } from "../../lib/labels/userCard";

describe("User card page", () => {
  before(() => {
    cy.resetAndSeed();
  });

  after(() => {
    cy.clearDatabase();
  });

  beforeEach(() => {
    cy.session("user-session", () => {
      cy.login();
    });
    cy.visit("/reports");
    cy.get("[data-cy=user-labels-generate-button]").click();
    cy.location("pathname").should("eq", "/reports/labels/usercard");
    cy.get("[data-cy=user-card-preview]").should("be.visible");
  });

  const pdfUrl = () => {
    cy.window().then((win) => cy.stub(win, "open").as("open"));
    cy.get("[data-cy=user-card-print]").click();
    return cy.get("@open").then((stub: any) => {
      return new URL(stub.firstCall.args[0], "http://localhost");
    });
  };

  it("sends the chosen content to the PDF", () => {
    cy.get("#user-card-id").click();
    cy.get("[data-cy=user-card-per-page-6]").click();
    pdfUrl().should((url: URL) => {
      expect(url.pathname).to.eq("/api/report/userlabels");
      const layout = JSON.parse(url.searchParams.get("layout")!);
      expect(layout.lines).to.include("id");
      expect(layout.perPage).to.eq(6);
    });
  });

  it("selects a class from the dropdown", () => {
    cy.get("[data-cy=user-card-who-class]").click();
    cy.get("[data-cy=user-card-class]").click();
    cy.get("[role=option]").last().click();
    pdfUrl().should((url: URL) => {
      expect(url.searchParams.get("ids")).to.match(/^\d+(,\d+)*$/);
    });
  });

  it("cannot create a PDF without a person", () => {
    cy.get("[data-cy=user-card-who-single]").click();
    cy.get("[data-cy=user-card-print]").should("be.disabled");
  });

  it("rejects an invalid card and invalid IDs", () => {
    const layout = JSON.stringify({ ...DEFAULT_USER_CARD, perPage: 7 });
    for (const query of [`layout=${encodeURIComponent(layout)}`, "ids=1,abc"]) {
      cy.request({
        url: `/api/report/userlabels?${query}`,
        failOnStatusCode: false,
      })
        .its("status")
        .should("eq", 400);
    }
  });
});
