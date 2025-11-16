import { getAllStories, deleteStory } from "../../utils/idb.js";

const BookmarkPage = {
  async render() {
    return `
      <section class="container view" id="bookmark-view">
        <h1>Bookmark Stories</h1>
        <div id="bookmark-list" class="stories-container"></div>
      </section>
    `;
  },

  async afterRender() {
    const container = document.getElementById("bookmark-list");

    const stories = await getAllStories();

    if (!stories || stories.length === 0) {
      container.innerHTML = `
        <p style="text-align:center; margin-top:30px;">Belum ada story yang disimpan.</p>
      `;
      return;
    }

    container.innerHTML = stories
      .map(
        (s) => `
        <div class="story-card">
          <h3>${s.name || "Tanpa nama"}</h3>
          <img src="${s.photoUrl}" alt="${s.name}" class="story-image" />

          <p>${s.description || ""}</p>

          <button class="btn-delete-bookmark" data-id="${s.id}">
            Hapus Bookmark
          </button>
        </div>
      `
      )
      .join("");

    // Hapus Bookmark
    document.querySelectorAll(".btn-delete-bookmark").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.id;
        await deleteStory(id);
        btn.parentElement.remove();

        if (container.children.length === 0) {
          container.innerHTML = `<p style="text-align:center; margin-top:30px;">Belum ada story yang disimpan.</p>`;
        }
      });
    });
  },
};

export default BookmarkPage;
