import { DEFAULT_USER_CARD } from "../../lib/labels/userCard";

describe("User card editor", () => {
  beforeEach(() => {
    cy.visit("/reports");
    cy.get("[data-cy=user-labels-generate-button]").click();
    cy.location("pathname").should("eq", "/reports/labels/usercard");
    cy.get("[data-cy=user-card-preview]").should("be.visible");
  });

  const choose = (row: number, column: number, label: RegExp) => {
    cy.get(`[data-cy=user-card-cell-${row}-${column}]`).click();
    cy.contains("[role=option]", label).click();
  };

  it("sends the chosen boxes to the PDF", () => {
    choose(1, 0, /^Ausweisnummer$/);
    cy.window().then((win) => cy.stub(win, "open").as("open"));
    cy.get("[data-cy=user-card-print]").click();
    cy.get("@open").should((stub: any) => {
      const url = new URL(stub.firstCall.args[0], "http://localhost");
      expect(url.pathname).to.eq("/api/report/userlabels");
      const layout = JSON.parse(url.searchParams.get("layout")!);
      expect(layout.cells[1][0]).to.eq("id");
    });
  });

  it("does not print fields that are no rectangle", () => {
    choose(1, 0, /^Schulname$/);
    choose(2, 0, /^Name$/);
    cy.get("[data-cy=user-card-invalid]").should("be.visible");
    cy.get("[data-cy=user-card-print]").should("be.disabled");
  });

  it("rejects an invalid layout", () => {
    const layout = JSON.stringify({ ...DEFAULT_USER_CARD, size: "poster" });
    cy.request({
      url: `/api/report/userlabels?layout=${encodeURIComponent(layout)}`,
      failOnStatusCode: false,
    })
      .its("status")
      .should("eq", 400);
  });
});
