const SUPABASE_URL = 'https://qyxyylyqupgtgdbkyweg.supabase.co';
const SUPABASE_KEY = 'sb_publishable_NiUKYzy86OyAe4h4NEAg9g_jJYdRUba';

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = (s) => document.querySelector(s);
const PER_PAGE = 10;
let isAdmin = false, posts = [], category = '', page = 1;
let editingPostId = null;
let currentPostId = null;
let selectedTag = '';
let commentCounts = {};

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
  .forEach((post, index) => {
    const displayNumber = found.length - ((page - 1) * PER_PAGE + index);
    showPost(post, displayNumber);
  }); 

  $('#pages').replaceChildren();
  for (let i = 1; i <= total; i++) {
    const button = document.createElement('button');
    button.textContent = i;
    if (i === page) button.className = 'on';
    button.onclick = () => { page = i; render(); };
    $('#pages').append(button);
  }
}



function showPost(post, displayNumber) {
  const item = document.createElement('div');
  item.className = 'post-row';

  const number = document.createElement('span');
  number.className = 'post-number';
  number.textContent = displayNumber;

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
views.textContent = commentCounts[post.id] || 0;
  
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
  currentPostId = post.id;
  

  $('#detail-category').textContent = post.category;
  $('#detail-title').textContent = post.title;
  $('#detail-date').textContent =
    new Date(post.created_at).toLocaleDateString('ko-KR');
  $('#detail-tags').textContent =
    (post.tags || []).map(tag => '#' + tag).join(' ');
  $('#detail-content').textContent = post.content;
  loadComments(post.id);

  // 관리자에게만 EDIT 버튼 표시
  $('#edit-post').hidden = !isAdmin;

  // EDIT 버튼 클릭
  $('#edit-post').onclick = () => {
    if (!isAdmin) return;

    editingPostId = post.id;

    $('#category').value = post.category;
    $('#title').value = post.title;
    $('#tags').value = (post.tags || []).join(', ');
    $('#content').value = post.content;

    $('#detail').hidden = true;
    $('#write').hidden = false;

    $('#write h2').textContent = 'Edit Post';
    $('#draft-status').textContent = '게시글 수정 중';
  };
}

async function loadComments(postId) {
  let data = [];

  if (isAdmin) {
    const { data: allComments, error } = await db
      .from('comments')
      .select('id, nickname, content, created_at, is_secret, parent_comment_id')
      .eq('post_id', postId)
      .order('created_at', { ascending: true });

    if (error) {
      console.error('댓글 불러오기 실패:', error.message);
      return;
    }

    data = allComments;

  } else {
    const { data: publicComments, error } = await db
      .from('comments')
      .select('id, nickname, content, created_at, is_secret, parent_comment_id')
      .eq('post_id', postId)
      .eq('is_secret', false)
      .order('created_at', { ascending: true });

    if (error) {
      console.error('댓글 불러오기 실패:', error.message);
      return;
    }

    // 전체 비밀 댓글의 표시용 정보 가져오기
    const { data: secretPlaceholders, error: placeholderError } =
      await db.rpc('get_secret_comment_placeholders', {
        p_post_id: postId
      });

    if (placeholderError) {
      console.error('비밀 댓글 목록 실패:', placeholderError.message);
      return;
    }

    // 내가 작성한 비밀 댓글 가져오기
    const key = `hyundesgarcons_secret_comments_${postId}`;
    const savedTokens = JSON.parse(localStorage.getItem(key) || '[]');

    let mySecretComments = [];

    for (const saved of savedTokens) {
      const { data: secretData, error: secretError } = await db.rpc(
        'get_secret_comment_thread',
        {
          p_post_id: postId,
          p_token: saved.token
        }
      );

      if (secretError) {
        console.error('비밀 댓글 불러오기 실패:', secretError.message);
        continue;
      }

      mySecretComments.push(
        ...secretData.map(comment => ({
          ...comment,
          is_secret: true
        }))
      );
    }

    // 내가 볼 수 없는 비밀 댓글은 내용만 숨겨서 표시
    const mySecretIds = new Set(
      mySecretComments.map(comment => String(comment.id))
    );

    const hiddenSecretComments = secretPlaceholders
      .filter(comment => !mySecretIds.has(String(comment.id)))
      .map(comment => ({
        ...comment,
        nickname: '',
        content: '비밀댓글 입니다.',
        is_secret: true,
        is_placeholder: true
      }));

    data = [
      ...publicComments,
      ...mySecretComments,
      ...hiddenSecretComments
    ].sort(
      (a, b) => new Date(a.created_at) - new Date(b.created_at)
    );
  }

  const list = $('#comment-list');
  list.replaceChildren();

  $('#comment-count').textContent = `COMMENT (${data.length})`;

  // 댓글 출력 함수
  function renderComment(comment, isReply = false) {
    const item = document.createElement('div');
    item.className = isReply
      ? 'comment-item comment-reply'
      : 'comment-item';

    const header = document.createElement('div');
    header.className = 'comment-header';

    const nickname = document.createElement('span');
    nickname.className = 'comment-nickname';

    nickname.textContent = comment.is_placeholder
  ? '🔒 비밀 댓글'
  : comment.is_secret
    ? `🔒 ${comment.nickname} (비밀 댓글)`
    : comment.nickname;

    const date = document.createElement('span');
    date.className = 'comment-date';
    date.textContent = new Date(comment.created_at)
      .toLocaleDateString('ko-KR');

    const content = document.createElement('p');
    content.className = 'comment-text';
    content.textContent = comment.content;

    header.append(nickname, date);
    item.append(header, content);

    // 원본 비밀 댓글에만 답글 버튼 표시
  if (comment.is_secret && !isReply && !comment.is_placeholder) {
      const replyButton = document.createElement('button');
      replyButton.type = 'button';
      replyButton.className = 'comment-reply-button';
      replyButton.textContent = '답글 달기';

    replyButton.onclick = () => {
  const existingForm = item.querySelector('.reply-form');

  if (existingForm) {
    existingForm.remove();
    return;
  }

  const form = document.createElement('form');
  form.className = 'reply-form';

  const nicknameInput = document.createElement('input');
  nicknameInput.type = 'text';
  nicknameInput.className = 'reply-nickname';
  nicknameInput.placeholder = '닉네임';
  nicknameInput.value = $('#comment-nickname').value.trim();
  nicknameInput.maxLength = 30;
  nicknameInput.required = true;

  const contentInput = document.createElement('textarea');
  contentInput.className = 'reply-content';
  contentInput.placeholder = '답글을 입력해 줘';
  contentInput.maxLength = 1000;
  contentInput.required = true;

  const submitButton = document.createElement('button');
  submitButton.type = 'submit';
  submitButton.textContent = '답글 등록';

  const cancelButton = document.createElement('button');
  cancelButton.type = 'button';
  cancelButton.textContent = '취소';

  cancelButton.onclick = () => form.remove();

  form.append(
    nicknameInput,
    contentInput,
    submitButton,
    cancelButton
  );

  item.append(form);

  form.onsubmit = async (event) => {
    event.preventDefault();

    const nicknameValue = nicknameInput.value.trim();
    const replyContent = contentInput.value.trim();

    if (!nicknameValue || !replyContent) {
      return alert('닉네임과 답글을 입력해 줘!');
    }

    let result;

    if (isAdmin) {
      result = await db.rpc('create_admin_secret_reply', {
        p_parent_comment_id: comment.id,
        p_nickname: nicknameValue,
        p_content: replyContent
      });
    } else {
      const key = `hyundesgarcons_secret_comments_${postId}`;
      const savedTokens = JSON.parse(
        localStorage.getItem(key) || '[]'
      );

      const saved = savedTokens.find(
        token => Number(token.id) === Number(comment.id)
      );

      if (!saved) {
        return alert('답글 작성 권한을 확인할 수 없어!');
      }

      result = await db.rpc('create_secret_reply', {
        p_parent_comment_id: comment.id,
        p_nickname: nicknameValue,
        p_content: replyContent,
        p_token: saved.token
      });
    }

    if (result.error) {
      return alert('답글 등록 실패: ' + result.error.message);
    }

       alert('답글을 등록했어!');
    await loadComments(postId);
  };
};

      item.append(replyButton);
    }

    return item;
  }

  // 원본 댓글과 답글을 구분해서 출력
  const rootComments = data.filter(
    comment => !comment.parent_comment_id
  );

  rootComments.forEach(comment => {
    list.append(renderComment(comment));

    const replies = data.filter(
      reply =>
        Number(reply.parent_comment_id) === Number(comment.id)
    );

    replies.forEach(reply => {
      list.append(renderComment(reply, true));
    });
  });
}
// 비밀 댓글 작성용 토큰 생성
function createSecretToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);

  return Array.from(bytes)
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('');
}

// 비밀 댓글 토큰 저장
function saveSecretCommentToken(postId, commentId, token) {
  const key = `hyundesgarcons_secret_comments_${postId}`;

  const saved = JSON.parse(
    localStorage.getItem(key) || '[]'
  );

  saved.push({
    id: commentId,
    token: token
  });

  localStorage.setItem(key, JSON.stringify(saved));
}

// 댓글 등록
$('#comment-form').onsubmit = async (event) => {
  event.preventDefault();

  if (!currentPostId) {
    return alert('게시글을 먼저 선택해 줘!');
  }

  const nickname = $('#comment-nickname').value.trim();
  const content = $('#comment-content').value.trim();
  const isSecret = $('#comment-secret').checked;

  if (!nickname || !content) {
    return alert('닉네임과 댓글을 입력해 줘!');
  }

  let error = null;

  if (isSecret) {
    const token = createSecretToken();

    const result = await db.rpc('create_secret_comment', {
      p_post_id: currentPostId,
      p_nickname: nickname,
      p_content: content,
      p_token: token
    });

    error = result.error;

    if (!error) {
      saveSecretCommentToken(
        currentPostId,
        result.data,
        token
      );
    }

  } else {
    const result = await db
      .from('comments')
      .insert({
        post_id: currentPostId,
        nickname: nickname,
        content: content,
        is_secret: false
      });

    error = result.error;
  }

  if (error) {
    console.error('댓글 등록 실패:', error.message);
    return alert('댓글 등록 실패: ' + error.message);
  }

  alert('댓글이 등록됐어!');

  event.target.reset();

  await loadComments(currentPostId);
};

async function loadPosts() {
  const { data, error } = await db.from('posts').select('*')
    .order('created_at', { ascending: false });

  if (error) return alert(error.message);

  posts = data;

  // 게시글별 전체 댓글 수 가져오기
  const { data: counts, error: countError } = await db.rpc(
    'get_post_comment_counts'
  );

  if (countError) {
    console.error('댓글 수 불러오기 실패:', countError.message);
    commentCounts = {};
  } else {
    commentCounts = {};

    counts.forEach(row => {
      commentCounts[row.post_id] = Number(row.comment_count);
    });
  }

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

  const postData = {
    category: $('#category').value,
    title: $('#title').value,
    content: $('#content').value,
    tags: tags
  };

  let error;

  if (editingPostId !== null) {
    // 기존 게시글 수정
    ({ error } = await db
      .from('posts')
      .update(postData)
      .eq('id', editingPostId));
  } else {
    // 새 게시글 작성
    ({ error } = await db
      .from('posts')
      .insert(postData));
  }

  if (error) {
    return alert('저장 실패: ' + error.message);
  }

  const wasEditing = editingPostId !== null;

  alert(wasEditing ? '게시글이 수정됐어!' : '게시글이 등록됐어!');

  // 새 글 작성일 때만 새 글 임시저장 삭제
  if (!wasEditing) {
    localStorage.removeItem(DRAFT_KEY);
  }

  editingPostId = null;
  event.target.reset();

  $('#write h2').textContent = 'New Post';
  $('#draft-status').textContent = '자동 임시저장 대기 중';

  $('#write').hidden = true;
  $('#detail').hidden = true;
  $('#list').hidden = false;
  $('#pages').hidden = false;
  $('#find').hidden = false;
  $('#tabs').hidden = false;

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
  loadDraft();
};

$('#back-write').onclick = () => {
  $('#write').hidden = true;
  $('#list').hidden = false;
  $('#pages').hidden = false;
  $('#find').hidden = false;
  $('#tabs').hidden = false;
};

// 임시저장 키
const DRAFT_KEY = 'hyundesgarcons_draft';

// 임시저장 실행
function saveDraft() {
  const draft = {
    category: $('#category').value,
    title: $('#title').value,
    tags: $('#tags').value,
    content: $('#content').value
  };

  localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));

  $('#draft-status').textContent = '임시저장 완료';
}

// 임시저장 불러오기
function loadDraft() {
  const saved = localStorage.getItem(DRAFT_KEY);

  if (!saved) return;

  try {
    const draft = JSON.parse(saved);

    $('#category').value = draft.category || 'text';
    $('#title').value = draft.title || '';
    $('#tags').value = draft.tags || '';
    $('#content').value = draft.content || '';

    $('#draft-status').textContent = '임시저장 내용을 불러왔어';
  } catch (error) {
    console.error('임시저장 불러오기 실패:', error);
  }
}

// 입력할 때마다 자동 임시저장
['category', 'title', 'tags', 'content'].forEach(id => {
  const field = $('#' + id);

  field.addEventListener('input', saveDraft);
  field.addEventListener('change', saveDraft);
});

// SAVE 버튼
$('#save-draft').onclick = saveDraft;
