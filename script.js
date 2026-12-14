const SUPABASE_URL = 'https://qyxyylyqupgtgdbkyweg.supabase.co';
const SUPABASE_KEY = 'sb_publishable_NiUKYzy86OyAe4h4NEAg9g_jJYdRUba';

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = (s) => document.querySelector(s);
const PER_PAGE = 10;
let isAdmin = false, posts = [], category = '', page = 1;
let selectedTag = '';

function render() {
  const word = $('#find').value.toLowerCase();
const found = posts.filter(p =>
  (!category || p.category === category) &&
  (!selectedTag || (p.tags || []).includes(selectedTag)) &&
  (p.title + p.content).toLowerCase().includes(word)
);
  const total = Math.max(1, Math.ceil(found.length / PER_PAGE));
  page = Math.min(page, total);

  $('#list').replaceChildren();
  found.slice((page - 1) * PER_PAGE, page * PER_PAGE)
  .forEach(showPost);
  $('#pages').replaceChildren();
  for (let i = 1; i <= total; i++) {
    const button = document.createElement('button');
    button.textContent = i;
    if (i === page) button.className = 'on';
    button.onclick = () => { page = i; render(); };
    $('#pages').append(button);
  }
}



function showPost(post) {
  const item = document.createElement('div');
  item.className = 'post-row';

  const number = document.createElement('span');
  number.className = 'post-number';
  number.textContent = post.id;

  const title = document.createElement('button');
  title.className = 'post-title';
  title.textContent = post.title;
  title.onclick = () => showDetail(post);


const tags = document.createElement('span');
tags.className = 'post-tags';

(post.tags || []).forEach(tag => {
  const tagButton = document.createElement('button');
  tagButton.type = 'button';
  tagButton.className = 'tag-button';
  tagButton.textContent = '#' + tag;

  tagButton.onclick = () => {
    selectedTag = selectedTag === tag ? '' : tag;
    page = 1;
    render();
  };

  tags.append(tagButton);
});

  const date = document.createElement('span');
  date.className = 'post-date';
  const d = new Date(post.created_at);
  date.textContent = [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0')
  ].join('.');

  const views = document.createElement('span');
  views.className = 'post-views';
  views.textContent = post.views || 0;

  item.append(number, title, tags, date, views);

  if (isAdmin) {
    const del = document.createElement('button');
    del.textContent = 'delete';
    del.onclick = async () => {
      if (!confirm('이 글을 삭제할까요?')) return;
      const { error } = await db.from('posts').delete().eq('id', post.id);
      if (error) return alert(error.message);
      loadPosts();
    };
    item.append(del);
  }

  $('#list').append(item);
}

function showDetail(post) {
  $('#list').hidden = true;
  $('#pages').hidden = true;
  $('#detail').hidden = false;

  $('#detail-category').textContent = post.category;
  $('#detail-title').textContent = post.title;
  $('#detail-date').textContent =
    new Date(post.created_at).toLocaleDateString('ko-KR');
  $('#detail-tags').textContent =
    (post.tags || []).map(tag => '#' + tag).join(' ');
  $('#detail-content').textContent = post.content;
}



async function loadPosts() {
  const { data, error } = await db.from('posts').select('*')
    .order('created_at', { ascending: false });
  if (error) return alert(error.message);
  posts = data;
  render();
}

// 카테고리 탭 만들기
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
  selectedTag = '';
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
  isAdmin = session?.user?.id ===
  '209d34cb-cfe8-467b-9576-98ca98c19e88';
   $('#write').hidden = true;
  $('#login').hidden = true;
  $('#show-login').hidden = isAdmin;
  $('#open-write').hidden = !isAdmin;
  $('#logout').hidden = !isAdmin;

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

  const tags = $('#tags').value
    .split(',')
    .map(tag => tag.trim())
    .filter(tag => tag.length > 0);

  const { error } = await db.from('posts').insert({
    category: $('#category').value,
    title: $('#title').value,
    content: $('#content').value,
    tags: tags
  });

  if (error) {
    return alert('게시 실패: ' + error.message);
  }

  alert('게시글이 등록됐어!');
  event.target.reset();
  loadPosts();
};
$('#back-list').onclick = () => {
  $('#detail').hidden = true;
  $('#list').hidden = false;
  $('#pages').hidden = false;
};

$('#open-write').onclick = () => {
  if (!isAdmin) return;

  $('#list').hidden = true;
  $('#pages').hidden = true;
  $('#detail').hidden = true;
  $('#find').hidden = true;
  $('#tabs').hidden = true;
  $('#write').hidden = false;
};

$('#back-write').onclick = () => {
  $('#write').hidden = true;
  $('#list').hidden = false;
  $('#pages').hidden = false;
  $('#find').hidden = false;
  $('#tabs').hidden = false;
};
