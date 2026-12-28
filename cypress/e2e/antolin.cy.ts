/// <reference types="cypress" />

// The badge on the cover of a book whose ISBN is in the Antolin list.
const ANTOLIN_LIST = [
  '"Autor";"Titel";"ISBN13";"Klasse";"wie oft gelesen"',
  '"Cypress Test";"Antolin gelistet";"9783551551672";"4";"10"',
].join("\n");

describe("Antolin badge", () => {
  let books: Record<string, number>;

  before(() => {
    cy.task("installAntolinList", ANTOLIN_LIST);
    cy.resetAndSeed();
    cy.task("seedScenario", "antolin").then((ids: any) => {
      books = ids.bookIdByLabel;
    });
  });

  after(() => {
    cy.task("restoreAntolinList");
    cy.clearDatabase();
  });

  beforeEach(() => {
    cy.session("user-session", () => {
      cy.login();
    });
    cy.intercept("GET", "/api/antolin/*").as("antolin");
  });

  it("marks a listed book and names the grade", () => {
    cy.visit(`/book/${books.antolinListed}`);
    cy.get("[data-cy=antolin-badge]")
      .should("be.visible")
      .and("contain", "Antolin")
      .and("have.attr", "title", "Bei Antolin gelistet, Klasse 4");
  });

  it("shows no badge for an ISBN that is not listed", () => {
    cy.visit(`/book/${books.antolinUnlisted}`);
    cy.wait("@antolin").its("response.body.listed").should("eq", false);
    cy.get("[data-cy=antolin-badge]").should("not.exist");
  });

  it("does not even ask for a book without ISBN", () => {
    cy.visit(`/book/${books.antolinNoIsbn}`);
    cy.get("[data-cy=book-cover-image]").should("be.visible");
    // eslint-disable-next-line cypress/no-unnecessary-waiting
    cy.wait(1000);
    cy.get("@antolin.all").should("have.length", 0);
    cy.get("[data-cy=antolin-badge]").should("not.exist");
  });
});
