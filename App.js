const SUPABASE_URL = "YOUR_SUPABASE_URL";
const SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_KEY";

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// UI Elements
const loginSection = document.getElementById("login-section");
const profileSection = document.getElementById("profile-section");
const chatSection = document.getElementById("chat-section");
const userControls = document.getElementById("user-controls");
const navUserName = document.getElementById("nav-user-name");
const messagesBox = document.getElementById("messages-box");
const districtFilter = document.getElementById("district-filter");

let currentUser = null;
let currentProfile = null;
let allMessages = [];
let realtimeChannel = null;

// 1. Login with Gmail
document.getElementById("google-login-btn").addEventListener("click", async () => {
  const { error } = await sb.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: window.location.origin + window.location.pathname
    }
  });
  if (error) alert("Login failed: " + error.message);
});

// 2. Logout
document.getElementById("logout-btn").addEventListener("click", async () => {
  await sb.auth.signOut();
  window.location.reload();
});

// 3. Check Auth State on Load
async function init() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return;

  currentUser = session.user;
  loginSection.classList.add("d-none");
  userControls.classList.remove("d-none");
  navUserName.textContent = currentUser.user_metadata.full_name || currentUser.email;

  // Check if Bihar profile exists
  const { data: profile } = await sb
    .from("profiles")
    .select("*")
    .eq("id", currentUser.id)
    .single();

  if (profile) {
    currentProfile = profile;
    showChat();
  } else {
    document.getElementById("prof-name").value = currentUser.user_metadata.full_name || "";
    profileSection.classList.remove("d-none");
  }
}

// 4. Save Bihar Profile
document.getElementById("profile-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const profileData = {
    id: currentUser.id,
    email: currentUser.email,
    name: document.getElementById("prof-name").value.trim(),
    age: Number(document.getElementById("prof-age").value),
    gender: document.getElementById("prof-gender").value,
    district: document.getElementById("prof-district").value,
    bio: document.getElementById("prof-bio").value.trim()
  };

  const { error } = await sb.from("profiles").insert([profileData]);
  if (error) {
    alert("Error saving profile: " + error.message);
    return;
  }

  currentProfile = profileData;
  profileSection.classList.add("d-none");
  showChat();
});

// 5. Load Messages & Listen in Real Time
async function showChat() {
  chatSection.classList.remove("d-none");

  const { data } = await sb
    .from("messages")
    .select("*")
    .order("created_at", { ascending: true });

  allMessages = data || [];
  renderMessages();

  // Subscribe to new incoming messages
  realtimeChannel = sb
    .channel("public:messages")
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "messages" },
      (payload) => {
        allMessages.push(payload.new);
        renderMessages();
      }
    )
    .subscribe();
}

function renderMessages() {
  const selectedDistrict = districtFilter.value;
  messagesBox.innerHTML = "";

  allMessages.forEach((msg) => {
    if (selectedDistrict !== "ALL" && msg.district !== selectedDistrict) return;

    const isMine = msg.user_id === currentUser.id;
    const div = document.createElement("div");
    div.className = `msg-card ${isMine ? "msg-mine" : "msg-other"}`;

    const meta = document.createElement("div");
    meta.className = "msg-meta";
    meta.textContent = `${msg.name} (${msg.age}, ${msg.district})`;

    const text = document.createElement("div");
    text.textContent = msg.text;

    div.appendChild(meta);
    div.appendChild(text);
    messagesBox.appendChild(div);
  });

  messagesBox.scrollTop = messagesBox.scrollHeight;
}

districtFilter.addEventListener("change", renderMessages);

// 6. Send Message
document.getElementById("chat-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = document.getElementById("msg-input");
  const text = input.value.trim();
  if (!text) return;

  const { error } = await sb.from("messages").insert([
    {
      user_id: currentUser.id,
      name: currentProfile.name,
      age: currentProfile.age,
      district: currentProfile.district,
      text
    }
  ]);

  if (error) {
    alert("Could not send message: " + error.message);
  } else {
    input.value = "";
  }
});

init();