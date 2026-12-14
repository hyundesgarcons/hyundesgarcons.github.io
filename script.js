const SUPABASE_URL = 'https://qyxyylyqupgtgdbkyweg.supabase.co';
const SUPABASE_KEY = 'sb_publishable_NiUKYzy86OyAe4h4NEAg9g_jJYdRUba';

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = (selector) => document.querySelector(selector);
const PER_PAGE = 5;
let isAdmin = false, posts = [], category = '', page = 1;

function render() {
  const word = $('#find').value.toLowerCase();
  const found = posts.filter(p =>
    (!category || p.category === category) &&
    (p.title + p.content).toLowerCase().includes(word));
  const total = Math.max(1, Math.ceil(found.length / PER_PAGE));
  page = Math.min(page, total);

  $('#list').replaceChildren();
  found.slice((page - 1) * PER_PAGE, page * PER_PAGE).forEach(showPost);

  $('#pages').replaceChildren();
  for (let i = 1; i <= total; i++) {
    const button = document.createElement('button');
    button.textContent = i;
    if (i === page) button.className = 'on';
    button.onclick = () => { page = i; render(); };
    $('#pages').append(button);
  }
}

// 제목을 누르면 본문이 펼쳐짐
function showPost(post) {
  const item = document.createElement('details');
  const summary = document.createElement('summary');
  const title = document.createElement('span');
  const date = document.createElement('small');
  const content = document.createElement('p');
  const d = new Date(post.created_at);

  title.textContent = post.title;
  date.textContent = [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map(n => String(n).padStart(2, '0')).join('.');
  content.textContent = post.content;
  summary.append(title, date);
  item.append(summary, content);

  if (isAdmin) {
    const button = document.createElement('button');
    button.textContent = 'delete';
    button.onclick = async () => {
      if (!confirm('이 글을 삭제할까요?')) return;
      const { error } = await db.from('posts').delete().eq('id', post.id);
      if (error) return alert(error.message);
      loadPosts();
    };
    item.append(button);
  }
  $('#list').append(item);
}

async function loadPosts() {
  const { data, error } = await db.from('posts').select('*')
    .order('created_at', { ascending: false });
  if (error) return alert(error.message);
  posts = data;
  render();
}

// <option>을 보고 카테고리 탭 만들기
document.querySelectorAll('#category option').forEach(o => {
  const button = document.createElement('button');
  button.textContent = o.textContent;
  button.dataset.value = o.value;
  $('#tabs').append(button);
});

$('#tabs').onclick = (event) => {
  const tab = event.target.closest('button');
  if (!tab) return;
  category = tab.dataset.value;
  page = 1;
  $('#find').value = '';
  document.querySelectorAll('#tabs button')
    .forEach(b => b.classList.toggle('on', b === tab));
  render();
};

$('#find').oninput = () => { page = 1; render(); };
$('#show-login').onclick = () => { $('#login').hidden = !$('#login').hidden; };
$('#logout').onclick = () => db.auth.signOut();

db.auth.onAuthStateChange((event, session) => {
  isAdmin = !!session;
  $('#write').hidden = !isAdmin;
  $('#login').hidden = true;
  $('#show-login').hidden = isAdmin;
  setTimeout(loadPosts, 0);
});

$('#login-form').onsubmit = async (event) => {
  event.preventDefault();
  const { error } = await db.auth.signInWithPassword({
    email: $('#email').value, password: $('#password').value });
  if (error) return alert('로그인 실패: ' + error.message);
  event.target.reset();
};

$('#post-form').onsubmit = async (event) => {
  event.preventDefault();
  const { error } = await db.from('posts').insert({
    category: $('#category').value,
    title: $('#title').value,
    content: $('#content').value });
  if (error) return alert('게시 실패: ' + error.message);
  event.target.reset();
  loadPosts();
};