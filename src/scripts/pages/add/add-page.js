import { getToken } from "../../utils/auth";
import { saveOutbox } from "../../utils/idb";

export default class AddPage {
  async render() {
    return `
      <section class="container view" id="add-view">
        <h1>Tambah Story</h1>
        <form id="add-form" enctype="multipart/form-data" novalidate>
          <div class="form-group">
            <label for="photo">Foto</label>
            <input id="photo" name="photo" type="file" accept="image/*" required />
            <button id="camera-btn" type="button">Gunakan Kamera</button>
          </div>
          <div class="form-group">
            <label for="description">Deskripsi</label>
            <textarea id="description" name="description" rows="4"></textarea>
          </div>
          <div class="form-group">
            <label for="coords">Koordinat (opsional — klik peta)</label>
            <input id="coords" name="coords" type="text" readonly placeholder="lat,lon" />
          </div>
          <div id="mini-map" style="height:300px; border-radius:8px;"></div>
          <button type="submit">Kirim Story</button>
        </form>
        <div id="result" aria-live="polite"></div>
      </section>
    `;
  }

  async afterRender() {
    const API = window.APP_API_BASE;
    const token = getToken();
    const form = document.getElementById("add-form");
    const result = document.getElementById("result");

    // mini map
    const map = L.map("mini-map").setView([0, 0], 2);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png").addTo(
      map
    );
    let marker = null;
    map.on("click", (e) => {
      const { lat, lng } = e.latlng;
      document.getElementById("coords").value = `${lat.toFixed(
        6
      )},${lng.toFixed(6)}`;
      if (marker) map.removeLayer(marker);
      marker = L.marker([lat, lng]).addTo(map);
    });

    // camera support
    const cameraBtn = document.getElementById("camera-btn");
    const photoInput = document.getElementById("photo");
    let stream = null;
    cameraBtn.addEventListener("click", async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        alert("Kamera tidak didukung.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: true });
        const video = document.createElement("video");
        video.autoplay = true;
        video.playsInline = true;
        video.srcObject = stream;
        // show modal-like area (simple)
        const wrapper = document.createElement("div");
        wrapper.style.position = "fixed";
        wrapper.style.left = "0";
        wrapper.style.top = "0";
        wrapper.style.right = "0";
        wrapper.style.bottom = "0";
        wrapper.style.background = "rgba(0,0,0,0.6)";
        wrapper.style.display = "flex";
        wrapper.style.alignItems = "center";
        wrapper.style.justifyContent = "center";
        const box = document.createElement("div");
        box.style.background = "#fff";
        box.style.padding = "8px";
        box.appendChild(video);
        const btnCapture = document.createElement("button");
        btnCapture.textContent = "Ambil";
        const btnClose = document.createElement("button");
        btnClose.textContent = "Tutup";
        box.appendChild(btnCapture);
        box.appendChild(btnClose);
        wrapper.appendChild(box);
        document.body.appendChild(wrapper);

        btnCapture.addEventListener("click", () => {
          const canvas = document.createElement("canvas");
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          canvas.getContext("2d").drawImage(video, 0, 0);
          canvas.toBlob(
            (blob) => {
              const f = new File([blob], "capture.jpg", { type: "image/jpeg" });
              const dt = new DataTransfer();
              dt.items.add(f);
              photoInput.files = dt.files;
            },
            "image/jpeg",
            0.9
          );
          // close
          stream.getTracks().forEach((t) => t.stop());
          stream = null;
          document.body.removeChild(wrapper);
        });

        btnClose.addEventListener("click", () => {
          if (stream) stream.getTracks().forEach((t) => t.stop());
          stream = null;
          document.body.removeChild(wrapper);
        });
      } catch (err) {
        alert("Gagal akses kamera: " + err.message);
      }
    });

    // submit
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      result.textContent = "";
      if (!photoInput.files || photoInput.files.length === 0) {
        result.textContent = "Foto wajib diunggah.";
        return;
      }
      if (!token) {
        result.textContent = "Anda harus login dahulu.";
        return;
      }

      try {
        const fd = new FormData();
        fd.append("photo", photoInput.files[0]);
        fd.append(
          "description",
          document.getElementById("description").value || ""
        );
        const coords = document.getElementById("coords").value;
        if (coords) {
          const [lat, lon] = coords.split(",");
          if (lat && lon) {
            fd.append("lat", lat);
            fd.append("lon", lon);
          }
        }
        result.textContent = "Mengirim story...";
        const res = await fetch(`${API}/stories`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: fd,
        });
        if (!res.ok) {
          const txt = await res.text();
          throw new Error(res.status + " " + txt);
        }
        const created = await res.json();
        result.textContent = "Berhasil mengirim story.";
        // dispatch a global event so the app can show a notification consistently
        try {
          window.dispatchEvent(
            new CustomEvent("story-created", { detail: created })
          );
        } catch (e) {}
        // also call global alert helper directly so user always sees an alert
        try {
          if (window && window.showAlertModal) {
            window.showAlertModal(
              `New story by ${created && created.name ? created.name : "You"}`,
              (created && created.description) || "Story berhasil ditambahkan.",
              created && created.id
                ? `/#/detail/${encodeURIComponent(created.id)}`
                : "/"
            );
          } else if (window && window.showInPageToast) {
            window.showInPageToast(
              `New story by ${created && created.name ? created.name : "You"}`,
              created && created.id
                ? `/#/detail/${encodeURIComponent(created.id)}`
                : "/"
            );
          } else {
            alert("Story berhasil ditambahkan.");
          }
        } catch (e) {}
        // show a system notification for the created story (if permitted)
        try {
          const notify = async () => {
            try {
              const reg = await navigator.serviceWorker.ready;
              const title = `Story berhasil dikirim`;
              const body =
                (created && created.description) ||
                "Story Anda berhasil dipublikasikan.";
              const data = {
                url:
                  created && created.id
                    ? `/#/detail/${encodeURIComponent(created.id)}`
                    : "/",
                story: created,
              };
              const opts = {
                body,
                icon: "/icons/icon-192.svg",
                badge: "/icons/icon-192.svg",
                data,
                tag: "story-new",
                renotify: true,
                vibrate: [100, 50, 100],
                actions: [{ action: "view", title: "Buka" }],
              };
              if (Notification.permission === "granted") {
                await reg.showNotification(title, opts);
              } else if (Notification.permission !== "denied") {
                const p = await Notification.requestPermission();
                if (p === "granted") await reg.showNotification(title, opts);
              }
            } catch (e) {
              // ignore notification errors
            }
          };
          if (window && window.document) notify();
        } catch (e) {}

        // fallback: if notification permission denied, show an in-page toast
        try {
          if (Notification.permission === "denied") {
            const ev = new CustomEvent("story-created", { detail: created });
            window.dispatchEvent(ev);
          }
        } catch (e) {}

        form.reset();
      } catch (err) {
        console.error(err);
        try {
          async function fileToDataUrl(file) {
            return await new Promise((resolve, reject) => {
              const fr = new FileReader();
              fr.onload = () => resolve(fr.result);
              fr.onerror = () => reject(fr.error);
              fr.readAsDataURL(file);
            });
          }
          const file = photoInput.files[0];
          const imageData = await fileToDataUrl(file);
          const pending = {
            description: document.getElementById("description").value || "",
            coords: document.getElementById("coords").value || "",
            imageData,
            createdAt: new Date().toISOString(),
            token: token || null,
          };
          await saveOutbox(pending);
          result.textContent =
            "Sedang offline — story disimpan secara lokal dan akan dikirim saat online.";

          // try to register background sync if supported
          if ("serviceWorker" in navigator && "SyncManager" in window) {
            try {
              const reg = await navigator.serviceWorker.ready;
              await reg.sync.register("sync-new-stories");
            } catch (e) {
              // ignore
            }
          }
          form.reset();
          return;
        } catch (e) {
          console.error("Save outbox failed", e);
          result.textContent = "Gagal mengirim: " + err.message;
        }
      }
    });

    // Coba koneksi — ini mungkin ditolak, tapi akan menunjukkan error yang berguna
    const ws = new WebSocket("ws://localhost:5173/");
    ws.addEventListener("open", () => console.log("WS open"));
    ws.addEventListener("error", (e) => console.log("WS error", e));
  }
}
