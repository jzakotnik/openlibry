/// <reference types="cypress" />

// User photos for ID cards: upload/serve/delete API, the edit-screen widget,
// removal together with the user, and the printed card PDF (which falls back to
// a placeholder silhouette when a user has no photo).
describe("User photo", () => {
  const FIXTURE = "cypress/fixtures/test-book-cover.jpg";
  let userId: number;
  let otherUserId: number;

  const imageUrl = (id: number) => `/api/user/${id}/image`;

  const getImage = (id: number) =>
    cy.request({ url: imageUrl(id), failOnStatusCode: false });

  const removeImage = (id: number) =>
    cy.request({
      method: "DELETE",
      url: imageUrl(id),
      failOnStatusCode: false,
    });

  before(() => {
    cy.resetAndSeed().then((ids) => {
      const names = Object.keys(ids.userIdByLastName);
      userId = ids.userIdByLastName[names[0]];
      otherUserId = ids.userIdByLastName[names[1]];
    });
  });

  after(() => {
    removeImage(userId);
    removeImage(otherUserId);
    cy.clearDatabase();
  });

  beforeEach(() => {
    cy.session("user-session", () => {
      cy.login();
    });
    removeImage(userId);
  });

  describe("API", () => {
    it("returns 404 when the user has no photo", () => {
      getImage(userId).its("status").should("eq", 404);
    });

    it("rejects a non-numeric user id", () => {
      cy.request({
        url: "/api/user/abc/image",
        failOnStatusCode: false,
      })
        .its("status")
        .should("eq", 400);
    });

    it("rejects unsupported methods", () => {
      cy.request({
        method: "PUT",
        url: imageUrl(userId),
        failOnStatusCode: false,
      })
        .its("status")
        .should("eq", 405);
    });

    it("rejects uploads for a user that does not exist", () => {
      cy.request({
        method: "POST",
        url: imageUrl(999999),
        failOnStatusCode: false,
      })
        .its("status")
        .should("eq", 404);
    });

    it("DELETE is idempotent", () => {
      removeImage(userId).then((res) => {
        expect(res.status).to.eq(200);
        expect(res.body.data.removed).to.eq(false);
      });
    });
  });

  describe("Edit screen", () => {
    beforeEach(() => {
      cy.visit(`/user/${userId}`);
    });

    it("shows the placeholder when there is no photo", () => {
      cy.get("[data-cy=user-image-placeholder]").should("be.visible");
      cy.get("[data-cy=user-image-delete]").should("not.exist");
    });

    it("uploads a photo, crops it to portrait and serves it", () => {
      cy.intercept("POST", "/api/user/*/image").as("upload");
      cy.get("[data-cy=user-image-input]").selectFile(FIXTURE, {
        force: true,
      });
      cy.wait("@upload").its("response.statusCode").should("eq", 200);

      cy.get("[data-cy=user-image-preview]")
        .should("be.visible")
        .and(($img) => {
          const img = $img[0] as HTMLImageElement;
          expect(img.naturalWidth).to.eq(300);
          expect(img.naturalHeight).to.eq(400);
        });

      getImage(userId).then((res) => {
        expect(res.status).to.eq(200);
        expect(res.headers["content-type"]).to.eq("image/jpeg");
        expect(res.headers["cache-control"]).to.contain("private");
      });
    });

    it("rejects a file that is not an image", () => {
      cy.intercept("POST", "/api/user/*/image").as("upload");
      cy.get("[data-cy=user-image-input]").selectFile(
        {
          contents: Cypress.Buffer.from("not an image"),
          fileName: "fake.jpg",
          mimeType: "image/jpeg",
        },
        { force: true },
      );
      cy.wait("@upload").its("response.statusCode").should("eq", 400);
      getImage(userId).its("status").should("eq", 404);
    });

    it("explains that a file is too large", () => {
      cy.get("[data-cy=user-image-input]").selectFile(
        {
          contents: Cypress.Buffer.alloc(11 * 1024 * 1024),
          fileName: "huge.jpg",
          mimeType: "image/jpeg",
        },
        { force: true },
      );
      cy.get("[data-cy=user-image-error]").should("contain", "10 MB");
    });

    it("removes the photo again", () => {
      cy.get("[data-cy=user-image-input]").selectFile(FIXTURE, {
        force: true,
      });
      cy.get("[data-cy=user-image-preview]").should("be.visible");

      cy.intercept("DELETE", "/api/user/*/image").as("remove");
      cy.get("[data-cy=user-image-delete]").click();
      cy.wait("@remove").its("response.statusCode").should("eq", 200);

      cy.get("[data-cy=user-image-placeholder]").should("be.visible");
      getImage(userId).its("status").should("eq", 404);
    });
  });

  describe("User list", () => {
    it("shows a thumbnail only for users with a photo", () => {
      cy.visit(`/user/${userId}`);
      cy.get("[data-cy=user-image-input]").selectFile(FIXTURE, {
        force: true,
      });
      cy.get("[data-cy=user-image-preview]").should("be.visible");

      cy.visit("/user");
      cy.get(`[data-cy=user_photo_${userId}]`)
        .should("be.visible")
        .and(($img) => {
          expect(($img[0] as HTMLImageElement).naturalWidth).to.eq(300);
        });
      cy.get(`[data-cy=user_photo_${otherUserId}]`).should("not.exist");
    });
  });

  describe("Deleting the user", () => {
    it("removes the photo together with the user", () => {
      cy.visit(`/user/${otherUserId}`);
      cy.get("[data-cy=user-image-input]").selectFile(FIXTURE, {
        force: true,
      });
      cy.get("[data-cy=user-image-preview]").should("be.visible");
      getImage(otherUserId).its("status").should("eq", 200);

      cy.request({ method: "DELETE", url: `/api/user/${otherUserId}` })
        .its("status")
        .should("eq", 200);

      getImage(otherUserId).its("status").should("eq", 404);
    });

    it("removes photos when several users are deleted at once", () => {
      // A throwaway user: the specs below still need the seeded one.
      const id = 9001;
      cy.request({
        method: "POST",
        url: "/api/user",
        body: { id, firstName: "Batch", lastName: "Delete", active: true },
      });
      cy.visit(`/user/${id}`);
      cy.get("[data-cy=user-image-input]").selectFile(FIXTURE, {
        force: true,
      });
      cy.get("[data-cy=user-image-preview]").should("be.visible");

      cy.request({ method: "DELETE", url: "/api/batch/user", body: [id] })
        .its("status")
        .should("eq", 200);

      getImage(id).its("status").should("eq", 404);
    });
  });

  describe("ID card PDF", () => {
    const pdfFor = (id: number) =>
      cy.request({
        url: `/api/report/userlabels?id=${id}`,
        encoding: "binary",
      });

    it("renders a card for a user without photo (placeholder)", () => {
      pdfFor(userId).then((res) => {
        expect(res.status).to.eq(200);
        expect(res.headers["content-type"]).to.eq("application/pdf");
        expect((res.body as string).slice(0, 5)).to.eq("%PDF-");
      });
    });

    it("renders a card for a user with an uploaded photo", () => {
      cy.visit(`/user/${userId}`);
      cy.get("[data-cy=user-image-input]").selectFile(FIXTURE, {
        force: true,
      });
      cy.get("[data-cy=user-image-preview]").should("be.visible");

      pdfFor(userId).then((res) => {
        expect(res.status).to.eq(200);
        expect((res.body as string).slice(0, 5)).to.eq("%PDF-");
      });
    });
  });
});
