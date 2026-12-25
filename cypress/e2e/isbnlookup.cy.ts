/// <reference types="cypress" />

// ISBN lookup against a LOCAL mock of the external services (DNB, Google Books,
// OpenLibrary, isbnsearch). Needs ISBN_MOCK_BASE in .env.test.local (see the
// example file); the app server then redirects its lookups to the mock, so
// nothing here touches the internet or any third-party quota.
//
// Chain order in the handler: dnb-sru, google, openlibrary, isbnsearch,
// dnb-portal. The first service with a titled result wins.

const ISBN = "9783608938289";
const ALL = ["dnb-sru", "google", "openlibrary", "isbnsearch", "dnb-portal"];

type Mode = Record<string, unknown>;

const setMock = (cfg: Record<string, Mode>) => cy.task("isbnMock:set", cfg);
const lookup = (isbn = ISBN) =>
  cy.request({
    url: `/api/book/FillBookByIsbn?isbn=${isbn}`,
    failOnStatusCode: false,
  });
const askedServices = () =>
  cy
    .task("isbnMock:requests")
    .then((r) => (r as { service: string }[]).map((x) => x.service));

describe("ISBN lookup against mocked external services", () => {
  before(() => {
    expect(
      Cypress.env("ISBN_MOCK_ENABLED"),
      "ISBN_MOCK_BASE must be set in .env.test.local (copy .env.test.local.example)",
    ).to.eq(true);
    cy.resetAndSeed();
  });

  beforeEach(() => {
    cy.task("isbnMock:reset");
    cy.session("user-session", () => {
      cy.login();
    });
  });

  after(() => {
    cy.task("isbnMock:reset");
    cy.clearDatabase();
  });

  it("rejects a request without an ISBN", () => {
    cy.request({
      url: "/api/book/FillBookByIsbn",
      failOnStatusCode: false,
    }).then((res) => {
      expect(res.status).to.eq(400);
      expect(res.body.error).to.be.a("string");
    });
  });

  it("returns normalised book data from the first service that finds the book", () => {
    setMock({
      google: { mode: "found", title: "Der Herr der Ringe", pages: 1234 },
    });
    lookup().then((res) => {
      expect(res.status).to.eq(200);
      expect(res.body.title).to.eq("Der Herr der Ringe");
      expect(res.body.author).to.eq("Muster, Maria");
      expect(res.body.pages).to.eq(1234); // string from the service becomes a number
      expect(res.body).not.to.have.property("topics");
    });
  });

  it("stops asking further services once one has answered", () => {
    setMock({ google: { mode: "found" }, openlibrary: { mode: "found" } });
    lookup().then((res) => expect(res.status).to.eq(200));
    askedServices().should("deep.equal", ["dnb-sru", "google"]);
  });

  it("sends the ISBN to the services without hyphens", () => {
    setMock({ google: { mode: "found" } });
    lookup("978-3-608-93828-9").then((res) => expect(res.status).to.eq(200));
    cy.task("isbnMock:requests").then((r) => {
      const google = (r as { service: string; url: string }[]).find(
        (x) => x.service === "google",
      );
      expect(google?.url).to.contain(`isbn:${ISBN}`);
    });
  });

  it("falls back to the next service when one answers with an error status", () => {
    setMock({
      google: { mode: "status", status: 500 },
      openlibrary: { mode: "found", title: "Aus OpenLibrary" },
    });
    lookup().then((res) => {
      expect(res.status).to.eq(200);
      expect(res.body.title).to.eq("Aus OpenLibrary");
    });
    askedServices().should("deep.equal", ["dnb-sru", "google", "openlibrary"]);
  });

  it("falls back when a service answers with a quota error (429)", () => {
    setMock({
      google: { mode: "status", status: 429 },
      openlibrary: { mode: "found", title: "Aus OpenLibrary" },
    });
    lookup().then((res) => {
      expect(res.status).to.eq(200);
      expect(res.body.title).to.eq("Aus OpenLibrary");
    });
  });

  it("falls back when a service sends an unparseable body", () => {
    setMock({
      google: { mode: "malformed" },
      openlibrary: { mode: "found", title: "Aus OpenLibrary" },
    });
    lookup().then((res) => {
      expect(res.status).to.eq(200);
      expect(res.body.title).to.eq("Aus OpenLibrary");
    });
  });

  it("falls back when a service drops the connection", () => {
    setMock({
      google: { mode: "reset" },
      openlibrary: { mode: "found", title: "Aus OpenLibrary" },
    });
    lookup().then((res) => {
      expect(res.status).to.eq(200);
      expect(res.body.title).to.eq("Aus OpenLibrary");
    });
  });

  it("answers 404 and lists every service when nobody knows the ISBN", () => {
    setMock({});
    lookup().then((res) => {
      expect(res.status).to.eq(404);
      expect(res.body.error).to.be.a("string");
      expect(res.body.details).to.have.length(ALL.length);
      res.body.details.forEach((d: any) => expect(d.status).to.eq("empty"));
    });
    askedServices().should("deep.equal", ALL);
  });

  it("answers 503 when every service is over quota (429)", () => {
    setMock(
      Object.fromEntries(ALL.map((s) => [s, { mode: "status", status: 429 }])),
    );
    lookup().then((res) => {
      expect(res.status).to.eq(503);
      expect(res.body.details).to.have.length(ALL.length);
      res.body.details.forEach((d: any) => {
        expect(d.status).to.eq("error");
        expect(d.reason).to.contain("429");
      });
    });
  });

  it("answers 503 when every connection is dropped", () => {
    setMock(Object.fromEntries(ALL.map((s) => [s, { mode: "reset" }])));
    lookup().then((res) => {
      expect(res.status).to.eq(503);
      res.body.details.forEach((d: any) => expect(d.status).to.eq("error"));
    });
  });

  it("answers 404 'partial failure' when some services failed and the rest found nothing", () => {
    setMock({ google: { mode: "status", status: 429 } });
    lookup().then((res) => {
      expect(res.status).to.eq(404);
      const byStatus = (st: string) =>
        res.body.details.filter((d: any) => d.status === st).length;
      expect(byStatus("error")).to.eq(1);
      expect(byStatus("empty")).to.eq(ALL.length - 1);
    });
  });

  it("treats an HTTP 404 from a service as 'unknown ISBN', not as a failure", () => {
    setMock(
      Object.fromEntries(ALL.map((s) => [s, { mode: "status", status: 404 }])),
    );
    lookup().then((res) => {
      expect(res.status).to.eq(404);
      res.body.details.forEach((d: any) => expect(d.status).to.eq("empty"));
    });
  });
});

describe("Autofill in the book form with mocked services", () => {
  before(() => {
    expect(Cypress.env("ISBN_MOCK_ENABLED")).to.eq(true);
    cy.resetAndSeed();
  });

  beforeEach(() => {
    cy.task("isbnMock:reset");
    cy.clearLocalStorage();
    cy.session("user-session", () => {
      cy.login();
    });
    cy.visit("/book/new");
    cy.get("[data-cy=book-edit-form]").should("be.visible");
  });

  after(() => {
    cy.task("isbnMock:reset");
    cy.clearDatabase();
  });

  it("fills title and author from the lookup", () => {
    setMock({
      google: { mode: "found", title: "Mock Titel", author: "Mock, Autor" },
    });
    cy.intercept("GET", "/api/book/FillBookByIsbn?*").as("fill");
    cy.get("[data-cy=book-isbn-field]").clear().type(ISBN);
    cy.get("[data-cy=autofill-button]").click();
    cy.wait("@fill").its("response.statusCode").should("eq", 200);
    cy.get("[data-cy=book-title-field]").should("have.value", "Mock Titel");
    cy.get("[data-cy=book-author-field]").should("have.value", "Mock, Autor");
  });

  it("says the sources are unreachable (not 'not found') when all services fail", () => {
    setMock(
      Object.fromEntries(ALL.map((s) => [s, { mode: "status", status: 429 }])),
    );
    cy.intercept("GET", "/api/book/FillBookByIsbn?*").as("fill");
    cy.get("[data-cy=book-isbn-field]").clear().type(ISBN);
    cy.get("[data-cy=autofill-button]").click();
    cy.wait("@fill").its("response.statusCode").should("eq", 503);
    cy.contains("Keine externe Buchquelle war erreichbar").should("be.visible");
    cy.get("[data-cy=autofill-button]").should("not.be.disabled");
  });

  it("tells the user when nothing is found and lets them enter the book by hand", () => {
    setMock({});
    cy.intercept("GET", "/api/book/FillBookByIsbn?*").as("fill");
    cy.get("[data-cy=book-isbn-field]").clear().type(ISBN);
    cy.get("[data-cy=autofill-button]").click();
    cy.wait("@fill").its("response.statusCode").should("eq", 404);

    cy.contains("nicht gefunden", { matchCase: false }).should("be.visible");
    cy.get("[data-cy=autofill-button]").should("not.be.disabled");

    cy.get("[data-cy=book-title-field]").type("Handeingabe");
    cy.get("[data-cy=book-author-field]").type("Hand, Eingabe");
    cy.intercept("POST", "/api/book").as("create");
    cy.get("[data-cy=save-book-button]").click();
    cy.wait("@create").its("response.statusCode").should("eq", 200);
  });
});

export {};
