// messages.js
(async function () {
  if (!Pivot.requireAuth()) return;
  Pivot.renderNavbar("messages");
  const socket = Pivot.initSocket();
  const me = Pivot.getUser();

  const params = new URLSearchParams(window.location.search);
  let activeConvoId = params.get("c") || null;
  let conversations = [];

  const listEl = document.getElementById("convo-list");
  const chatCol = document.getElementById("chat-col");

  function convoItemHTML(c) {
    const img = c.listing?.image || "/img/placeholder.svg";
    return `
      <div class="convo-item ${c.id === activeConvoId ? "active" : ""}" data-id="${c.id}">
        <img src="${c.otherUser?.avatar}" class="avatar" alt="${c.otherUser?.name}" />
        <div style="flex:1; min-width:0;">
          <div class="row between">
            <strong class="small">${c.otherUser?.name || "Unknown"}</strong>
            <span class="small muted">${Pivot.timeAgo(c.lastMessageAt)}</span>
          </div>
          ${c.listing ? `<div class="small muted" style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">Regarding: ${c.listing.title}</div>` : ""}
          <div class="small" style="color:${c.unread ? "var(--ink)" : "var(--slate)"}; font-weight:${c.unread ? "600" : "400"}; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
            ${c.lastMessage || "Say hello 👋"}
          </div>
        </div>
        ${c.unread ? `<span class="badge-dot" style="position:static; width:9px; height:9px;"></span>` : ""}
        <button class="convo-delete-btn" data-delete-convo="${c.id}" title="Delete this chat">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg>
        </button>
      </div>
    `;
  }

  async function deleteConversation(id) {
    const isAdmin = Pivot.isAdmin();
    const msg = isAdmin
      ? "Delete this entire chat for both people? This can't be undone (Developer action)."
      : "Delete this chat? It will be removed from your inbox.";
    if (!confirm(msg)) return;
    try {
      await Pivot.api(`/conversations/${id}`, { method: "DELETE" });
      Pivot.toast("Chat deleted", "success");
      if (activeConvoId === id) {
        activeConvoId = null;
        chatCol.innerHTML = `<div class="empty-state" style="margin:auto;"><h3>Select a conversation</h3><p>Pick a thread on the left, or connect with a seller from any listing.</p></div>`;
      }
      loadConversations();
    } catch (e) { Pivot.toast(e.message, "error"); }
  }

  async function loadConversations() {
    try {
      const res = await Pivot.api("/conversations");
      conversations = res.conversations;
      renderList();
      if (activeConvoId) {
        openConversation(activeConvoId);
      } else if (conversations.length) {
        openConversation(conversations[0].id);
      }
    } catch (e) {
      Pivot.toast(e.message, "error");
    }
  }

  function renderList(filter = "") {
    const items = conversations.filter((c) =>
      !filter || c.otherUser?.name.toLowerCase().includes(filter.toLowerCase()) || c.listing?.title.toLowerCase().includes(filter.toLowerCase())
    );
    listEl.innerHTML = `
      <div style="padding:16px;"><input type="text" id="convo-search" placeholder="Search" value="${filter}" /></div>
      ${items.length ? items.map(convoItemHTML).join("") : `<div class="empty-state small">No conversations yet.</div>`}
    `;
    document.getElementById("convo-search").addEventListener("input", (e) => renderList(e.target.value));
    listEl.querySelectorAll(".convo-item").forEach((el) => {
      el.addEventListener("click", () => openConversation(el.dataset.id));
    });
    listEl.querySelectorAll("[data-delete-convo]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        deleteConversation(btn.dataset.deleteConvo);
      });
    });
  }

  async function openConversation(id) {
    activeConvoId = id;
    listEl.querySelectorAll(".convo-item").forEach((el) => el.classList.toggle("active", el.dataset.id === id));
    const convo = conversations.find((c) => c.id === id);
    if (!convo) return;

    chatCol.innerHTML = `
      <div class="chat-header">
        <img src="${convo.otherUser?.avatar}" class="avatar" alt="" />
        <div style="flex:1;">
          <div class="row gap-8" style="align-items:center;">
            <strong>${convo.otherUser?.name}</strong>
            <span class="small muted" style="color:var(--success);">Online</span>
          </div>
          ${convo.listing ? `<a href="/item.html?id=${convo.listing.id}" class="small muted">Regarding: ${convo.listing.title}</a>` : ""}
        </div>
        <button class="icon-btn" id="call-btn" title="Call">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.362 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.338 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
        </button>
        <a class="icon-btn" href="/profile.html?id=${convo.otherUser?.id}" title="Profile Info">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
        </a>
        <button class="icon-btn" id="delete-chat-btn" title="Delete this chat">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg>
        </button>
      </div>
      <div class="chat-scroll" id="chat-scroll"><div class="empty-state small">Loading...</div></div>
      <div class="chat-input-row">
        <input type="text" id="chat-input" placeholder="Type your message..." />
        <button class="btn btn-primary" id="chat-send">Send</button>
      </div>
    `;

    document.getElementById("call-btn").addEventListener("click", () => Pivot.toast("Voice calling isn't available in this demo.", "default"));
    document.getElementById("delete-chat-btn").addEventListener("click", () => deleteConversation(id));

    try {
      const { messages } = await Pivot.api(`/conversations/${id}/messages`);
      renderMessages(messages);
    } catch (e) {
      Pivot.toast(e.message, "error");
    }

    document.getElementById("chat-send").addEventListener("click", sendMessage);
    document.getElementById("chat-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") sendMessage();
    });

    // clear unread locally
    convo.unread = 0;
  }

  function messageHTML(m) {
    const mine = m.senderId === me.id;
    const canDelete = mine || Pivot.isAdmin();
    return `
      <div class="msg-row ${mine ? "me" : ""}" data-msg-id="${m.id}">
        ${canDelete ? `<button class="msg-del" data-delete-msg="${m.id}" title="Delete message"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0-1 14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2L4 6"/></svg></button>` : ""}
        <div style="display:flex; flex-direction:column; align-items:${mine ? "flex-end" : "flex-start"};">
          <div class="bubble ${mine ? "me" : "them"}">${escapeHTML(m.text)}</div>
          <span class="bubble-time">${Pivot.timeAgo(m.createdAt)}</span>
        </div>
      </div>
    `;
  }

  function attachMessageDeleteHandlers(scroll) {
    scroll.querySelectorAll("[data-delete-msg]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("Delete this message?")) return;
        const msgId = btn.dataset.deleteMsg;
        try {
          await Pivot.api(`/messages/${msgId}`, { method: "DELETE" });
          scroll.querySelector(`[data-msg-id="${msgId}"]`)?.remove();
        } catch (e) { Pivot.toast(e.message, "error"); }
      });
    });
  }

  function renderMessages(messages) {
    const scroll = document.getElementById("chat-scroll");
    if (!messages.length) {
      scroll.innerHTML = `<div class="empty-state small">No messages yet — say hello!</div>`;
      return;
    }
    scroll.innerHTML = messages.map(messageHTML).join("");
    attachMessageDeleteHandlers(scroll);
    scroll.scrollTop = scroll.scrollHeight;
  }

  function escapeHTML(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  async function sendMessage() {
    const input = document.getElementById("chat-input");
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    try {
      const { message } = await Pivot.api("/messages", { method: "POST", body: { conversationId: activeConvoId, text } });
      const scroll = document.getElementById("chat-scroll");
      if (scroll.querySelector(".empty-state")) scroll.innerHTML = "";
      scroll.insertAdjacentHTML("beforeend", messageHTML(message));
      attachMessageDeleteHandlers(scroll);
      scroll.scrollTop = scroll.scrollHeight;
      loadConversations();
    } catch (e) {
      Pivot.toast(e.message, "error");
    }
  }

  if (socket) {
    socket.on("new_message", (message) => {
      if (message.conversationId === activeConvoId) {
        const scroll = document.getElementById("chat-scroll");
        if (scroll) {
          if (scroll.querySelector(".empty-state")) scroll.innerHTML = "";
          scroll.insertAdjacentHTML("beforeend", messageHTML(message));
          attachMessageDeleteHandlers(scroll);
          scroll.scrollTop = scroll.scrollHeight;
        }
      }
      loadConversations();
    });
  }

  loadConversations();
})();
