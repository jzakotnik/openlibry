/// <reference types="cypress" />

// Neither Anthropic nor an ISBN service is called: the endpoints are stubbed,
// so the spec needs no API key.

const API = "/api/book/suggestTags";
const FIRST = "9783608938289";
const SECOND = "9783596906673";

const scan = (isbn: string) => {
  cy.get("[data-cy=batch-scan-isbn-input]").type(isbn);
  cy.get("[data-cy=batch-scan-add-button]").click();
  cy.contains("[data-cy=batch-scan-entry]", `Buch ${isbn}`);
};

const entry = (isbn: string) =>
  cy.contains("[data-cy=batch-scan-entry]", `Buch ${isbn}`);

const login = () =>
  cy.session("user-session", () => {
    cy.login();
  });

const suggestButton = () => cy.get("[data-cy=batch-scan-suggest-tags-button]");

describe("AI keywords in the batch scan", () => {
  before(() => {
    cy.resetAndSeed().then((seed) => {
      login();
      // gives the library a keyword that the suggestions can match
      cy.request("PUT", `/api/book/${seed.bookAId}`, { topics: "Meer" });
    });
  });

  after(() => {
    cy.clearDatabase();
  });

  beforeEach(() => {
    login();
    cy.intercept("GET", "/api/book/FillBookByIsbn*", (req) => {
      req.reply({ title: `Buch ${req.query.isbn}`, author: "Test" });
    });
    cy.intercept("GET", "/api/book/fetchCover*", { statusCode: 404 });
  });

  it("stays hidden without an API key", () => {
    cy.intercept("GET", API, { enabled: false }).as("status");
    cy.visit("/book/batchscan");
    cy.wait("@status");
    scan(FIRST);
    cy.get("[data-cy=batch-scan-import-button]").should("be.visible");
    suggestButton().should("not.exist");
  });

  describe("with an API key", () => {
    beforeEach(() => {
      cy.intercept("GET", API, { enabled: true });
      cy.visit("/book/batchscan");
      scan(FIRST);
      scan(SECOND);
    });

    it("tags all books, marks new keywords and imports them", () => {
      cy.intercept("POST", API, (req) => {
        req.reply({ delay: 1000, body: { tags: ["Meer", req.body.title] } });
      }).as("suggest");

      suggestButton().should("contain.text", "(2)").click();
      cy.get("[data-cy=batch-scan-import-button]").should("be.disabled");
      cy.wait(["@suggest", "@suggest"]);
      cy.contains("KI-Schlagwörter ergänzt: 2 von 2").should("be.visible");

      entry(FIRST).within(() => {
        cy.contains("[data-cy=topic-chip-existing]", "Meer");
        cy.contains("[data-cy=topic-chip-new]", `Buch ${FIRST}`);
        cy.get("[data-cy=topic-chip-existing] button").click();
        cy.get("[data-cy=topic-chip-existing]").should("not.exist");
      });

      cy.intercept("POST", "/api/book").as("create");
      cy.get("[data-cy=batch-scan-import-button]").should("be.enabled").click();
      cy.wait(["@create", "@create"]).then((calls) => {
        const topics = calls.map((call) => call.request.body.topics).sort();
        expect(topics).to.deep.eq([`Buch ${FIRST}`, `Meer;Buch ${SECOND}`]);
      });

      // the import made these keywords part of the library
      scan(FIRST);
      suggestButton().click();
      entry(FIRST).contains("[data-cy=topic-chip-existing]", `Buch ${FIRST}`);
    });

    it("keeps a keyword added while the suggestions are running", () => {
      cy.intercept("POST", API, { delay: 3000, body: { tags: ["Meer"] } });
      suggestButton().click();
      entry(FIRST).contains("button", "+ Schlagwort").click();
      cy.get("[cmdk-input]").type("Eigenes");
      cy.contains("button", "hinzufügen").trigger("mousedown");
      entry(FIRST).contains("[data-cy=topic-chip-new]", "Eigenes");
      entry(FIRST).contains("[data-cy=topic-chip-existing]", "Meer");
      entry(FIRST).contains("[data-cy=topic-chip-new]", "Eigenes");
    });

    it("asks again only for books that have no suggestions yet", () => {
      let failFirst = true;
      cy.intercept("POST", API, (req) => {
        if (failFirst && req.body.title === `Buch ${FIRST}`) {
          req.reply({ statusCode: 502, body: {} });
        } else {
          req.reply({ tags: ["Meer"] });
        }
      }).as("suggest");

      suggestButton().click();
      cy.contains("KI-Vorschlag fehlgeschlagen: 1 von 2").should("be.visible");
      cy.get("[data-cy=batch-scan-import-button]").should("be.enabled");

      suggestButton()
        .should("contain.text", "(1)")
        .then(() => {
          failFirst = false;
        });
      suggestButton().click();
      entry(FIRST).contains("[data-cy=topic-chip-existing]", "Meer");
      suggestButton().should("contain.text", "(0)").and("be.disabled");
      cy.get("@suggest.all").should("have.length", 3);
    });
  });
});

export {};
