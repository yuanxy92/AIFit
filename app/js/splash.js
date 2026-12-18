(function () {
  // 每次冷启动（页面加载）都展示，?splash=0 可关闭。
  const AUTO_DISMISS_MS = 2000;
  const POSES = [
    { id: 'crunch', src: './img/splash-workout.png', alt: '努力做卷腹的黄色小人' },
    { id: 'squat', src: './img/splash-squat.png', alt: '练习深蹲的黄色小人' },
    { id: 'lift', src: './img/splash-lift.png', alt: '举哑铃的黄色小人' },
    { id: 'rope', src: './img/splash-rope.png', alt: '跳绳的黄色小人' },
    { id: 'run', src: './img/splash-run.png', alt: '跑步的黄色小人' },
    { id: 'box', src: './img/splash-box.png', alt: '练习拳击的黄色小人' },
    { id: 'stretch', src: './img/splash-stretch.png', alt: '运动后拉伸的黄色小人' },
  ];

  const params = new URLSearchParams(window.location.search);
  const forced = params.get('splash');

  const splash = document.getElementById('appSplash');
  if (!splash || forced === '0') {
    if (splash) splash.remove();
    return;
  }

  const poseParam = params.get('pose');
  const pose = (poseParam && POSES.find((item) => item.id === poseParam || item.src.includes(poseParam)))
    || POSES[Math.floor(Math.random() * POSES.length)]
    || POSES[0];
  const character = splash.querySelector('.splash-character');
  if (character && pose) {
    character.src = pose.src;
    character.alt = pose.alt;
  }

  document.body.classList.add('splash-open');
  let closed = false;
  let timer = 0;

  function close() {
    if (closed) return;
    closed = true;
    window.clearTimeout(timer);
    splash.classList.add('is-leaving');
    document.body.classList.remove('splash-open');
    window.setTimeout(() => splash.remove(), 420);
  }

  splash.addEventListener('click', close);
  document.getElementById('splashSkip')?.addEventListener('click', (event) => {
    event.stopPropagation();
    close();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') close();
  });
  if (params.get('stay') !== '1') {
    timer = window.setTimeout(close, AUTO_DISMISS_MS);
  }
})();
