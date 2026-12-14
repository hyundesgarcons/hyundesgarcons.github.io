const SUPABASE_URL = 'https://qyxyylyqupgtgdbkyweg.supabase.co';
const SUPABASE_KEY = 'sb_publishable_NiUKYzy86OyAe4h4NEAg9g_jJYdRUba';

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
let isAdmin = false;

// 글 하나 보여주기
function showPost(post) {
  const article = document.createElement('article');
  article.className = 'post';
  const title = document.createElement('h3');
  const content = document.createElement('p');
  title.textContent = post.title;
  content.textContent = post.content;
  content.style.whiteSpace = 'pre-wrap';
  article.append(title, content);

  if (isAdmin) {
    const button = document.createElement('button');
    button.textContent = '삭제';
    button.addEventListener('click', async function () {
      if (!confirm('이 글을 삭제할까요?')) return;
      const { error } = await db.from('posts').delete().eq('id', post.id);
      if (error) return alert(error.message);
      loadPosts();
    });
    article.append(button);
  }
  document.querySelector('#' + post.category).append(article);
}

// 저장된 글 불러오기
async function loadPosts() {
  const { data, error } = await db.from('posts').select('*').order('created_at', { ascending: false });
  if (error) return alert(error.message);
  document.querySelectorAll('.post').forEach(function (el) { el.remove(); });
  data.forEach(showPost);
}

// 로그인 상태에 따라 화면 바꾸기
db.auth.onAuthStateChange(function (event, session) {
  isAdmin = !!session;
  document.querySelector('#write').hidden = !isAdmin;
  document.querySelector('#login').hidden = isAdmin;
  setTimeout(loadPosts, 0);
});

document.querySelector('#login-form').addEventListener('submit', async function (event) {
  event.preventDefault();
  const { error } = await db.auth.signInWithPassword({
    email: document.querySelector('#email').value,
    password: document.querySelector('#password').value
  });
  if (error) return alert('로그인 실패: ' + error.message);
  event.target.reset();
});

document.querySelector('#logout').addEventListener('click', function () {
  db.auth.signOut();
});

document.querySelector('#post-form').addEventListener('submit', async function (event) {
  event.preventDefault();
  const { error } = await db.from('posts').insert({
    category: document.querySelector('#category').value,
    title: document.querySelector('#title').value,
    content: document.querySelector('#content').value
  });
  if (error) return alert('게시 실패: ' + error.message);
  event.target.reset();
  loadPosts();
});