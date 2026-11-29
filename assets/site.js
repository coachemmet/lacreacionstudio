const menuButton = document.querySelector('.nav-toggle')
const navigation = document.querySelector('.nav-links')

if (menuButton && navigation) {
  document.documentElement.classList.add('js')

  function toggleMenu(open) {
    menuButton.setAttribute('aria-expanded', String(open))
    menuButton.textContent = open ? 'Cerrar' : 'Menú'
    navigation.classList.toggle('is-open', open)
  }

  menuButton.addEventListener('click', () => {
    toggleMenu(menuButton.getAttribute('aria-expanded') !== 'true')
  })

  navigation.addEventListener('click', (event) => {
    if (event.target.closest('a')) toggleMenu(false)
  })

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && navigation.classList.contains('is-open')) {
      toggleMenu(false)
      menuButton.focus()
    }
  })

  window.matchMedia('(max-width: 820px)').addEventListener('change', () => {
    toggleMenu(false)
  })
}

const currentYear = document.querySelector('.current-year')
if (currentYear) currentYear.textContent = String(new Date().getFullYear())

const scrollItems = document.querySelectorAll(
  '#servicios .section-head, #servicios .service-card, .profile-grid .profile'
)

if (scrollItems.length && 'IntersectionObserver' in window) {
  const scrollObserver = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue
      target.classList.add('scroll-enter')
      scrollObserver.unobserve(target)
    }
  }, { rootMargin: '0px 0px -20px 0px' })

  scrollItems.forEach((item) => scrollObserver.observe(item))
}

if (!document.querySelector('.mini-emmet')) {
  const chat = document.createElement('details')
  chat.className = 'mini-emmet'
  chat.id = 'mini-emmet'
  chat.innerHTML = `
    <summary class="button">💬 Habla con nosotros</summary>
    <section class="mini-emmet-panel" aria-labelledby="mini-emmet-title">
      <h2 id="mini-emmet-title">Mini Emmet</h2>
      <p>¡Hola! Soy Mini Emmet, asistente de Elí Pachano. ¿Qué quieres conocer de La Creación Studio?</p>
      <div class="mini-emmet-options"></div>
      <p class="mini-emmet-reply" role="status" aria-atomic="true"></p>
      <a class="mini-emmet-link" hidden></a>
    </section>
  `

  const topics = [
    {
      label: 'Audiovisual',
      reply: 'Producimos videos comerciales, fotografía y contenido para redes. Cuéntanos qué quieres grabar y para cuándo.',
      linkLabel: 'Ver servicios',
      href: './index.html#servicios'
    },
    {
      label: 'Streaming y eventos',
      reply: 'Hacemos transmisiones en vivo multicámara, eventos híbridos y producción técnica para entrevistas, conferencias y shows.',
      linkLabel: 'Ver producciones en vivo',
      href: './producciones-en-vivo.html'
    },
    {
      label: 'Podcast',
      reply: 'Te ayudamos con la producción, grabación, edición y dirección visual de tu podcast. También puedes conocer nuestros programas y talentos.',
      linkLabel: 'Ver podcasts y talentos',
      href: './talentos.html'
    },
    {
      label: 'Marca, redes y web',
      reply: 'Creamos identidades visuales, campañas, contenido para redes, sitios web y páginas para promocionar proyectos.',
      linkLabel: 'Ver servicios',
      href: './index.html#servicios'
    },
    {
      label: 'Fútbol Fest',
      reply: 'Es nuestro torneo de fútbol menor en Mérida. En la página del evento te cuento sobre las inscripciones, categorías, beneficios y patrocinios.',
      linkLabel: 'Ir al asistente de Fútbol Fest',
      href: './futbol-fest.html#mini-emmet'
    },
    {
      label: 'Gaming Fest',
      reply: 'Es nuestra propuesta de festival de gaming y esports. Conoce sus espacios y actividades en la página del proyecto.',
      linkLabel: 'Ver Gaming Fest',
      href: './gaming-fest.html'
    },
    {
      label: 'La Creación TV',
      reply: 'Aquí encuentras nuestros podcasts originales, entrevistas y transmisiones.',
      linkLabel: 'Ver La Creación TV',
      href: './index.html#tv'
    },
    {
      label: 'Cotizar o hablar con Elí',
      reply: 'Cuéntale a Elí qué quieres producir, dónde y para cuándo. Puedes escribirle directamente por WhatsApp.',
      linkLabel: 'Escribirle a Elí por WhatsApp',
      href: 'https://wa.me/584220710134?text=' + encodeURIComponent('Hola, Elí. Vengo del chat de Mini Emmet y quiero conversar sobre un proyecto con La Creación Studio.'),
      external: true
    }
  ]

  const options = chat.querySelector('.mini-emmet-options')
  const reply = chat.querySelector('.mini-emmet-reply')
  const link = chat.querySelector('.mini-emmet-link')

  for (const topic of topics) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = topic.label
    button.addEventListener('click', () => {
      reply.textContent = topic.reply
      link.textContent = topic.linkLabel
      link.href = topic.href
      link.target = topic.external ? '_blank' : '_self'
      link.rel = topic.external ? 'noopener noreferrer' : ''
      link.hidden = false
    })
    options.append(button)
  }

  chat.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && chat.open) {
      chat.open = false
      chat.querySelector('summary').focus()
    }
  })

  document.body.append(chat)
  if (window.location.hash === '#mini-emmet') chat.open = true
}
