<script lang="ts">
  // Piccolo set di icone a tratto (24×24)
  let { n, s = 24 }: { n: string; s?: number } = $props();
  const P: Record<string, string> = {
    cerca: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
    mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
    indietro: 'M15 5l-7 7 7 7',
    avanti: 'M9 5l7 7-7 7',
    piu: 'M12 5v14M5 12h14',
    magazzino: 'M3 10l9-6 9 6v10H3zM7 20v-6h10v6M7 17h10',
    scaffale: 'M5 3v18M19 3v18M5 8h14M5 13h14M5 18h14',
    cassettiera: 'M5 3h14v18H5zM5 9h14M5 15h14M10 6h4M10 12h4M10 18h4',
    armadio: 'M4 3h16v18H4zM12 3v18M10 11v2M14 11v2',
    tavolo: 'M3 8h18M5 8v12M19 8v12M5 14h14',
    pannello: 'M4 4h16v12H4zM8 8h.01M12 8h.01M16 8h.01M8 12h.01M12 12h.01M16 12h.01M9 16v4M15 16v4',
    zona: 'M4 4h6M14 4h6M20 4v6M20 14v6M20 20h-6M10 20H4M4 20v-6M4 10V4',
    scatola: 'M3 8l9-4 9 4v9l-9 4-9-4zM3 8l9 4 9-4M12 12v9',
    oggetto: 'M12 3l2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8z',
    ripiano: 'M3 15h18M5 15V9h5v6M12 15v-4h6v4',
    cassetto: 'M4 7h16v12H4zM4 11h16M10 14h4',
    modifica: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
    sposta: 'M5 12h14M15 8l4 4-4 4M9 4l-4 4 4 4',
    mappa: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15',
    mirino: 'M12 3v4M12 17v4M3 12h4M17 12h4M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8',
    croce: 'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3',
    forbici: 'M6 6a2.5 2.5 0 1 0 0 .01M6 18a2.5 2.5 0 1 0 0 .01M8 7.5 20 18M8 16.5 20 6',
    elimina: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
    foto: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    altro: 'M5 12h.01M12 12h.01M19 12h.01',
    esplora: 'M4 6h16M4 12h16M4 18h10',
    storico: 'M12 7v5l3 2M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
    prestito: 'M16 3l4 4-4 4M20 7H9a4 4 0 0 0 0 8h1M8 21l-4-4 4-4M4 17h11',
    backup: 'M12 3v12M7 10l5 5 5-5M4 17v3h16v-3',
    ripristina: 'M12 21V9M7 14l5-5 5 5M4 7V4h16v3',
    x: 'M6 6l12 12M18 6L6 18',
    check: 'M5 12l5 5 9-10',
    avviso: 'M12 3l10 18H2zM12 10v5M12 18h.01',
    mensola: 'M3 9h18M6 9v4l3-4M18 9v4l-3-4',
    arredo: 'M4 20V9l8-5 8 5v11M9 20v-6h6v6',
    porta: 'M6 21V3h12v18M3 21h18M14 12h.01',
    finestra: 'M4 4h16v16H4zM12 4v16M4 12h16',
    saracinesca: 'M3 4h18v16H3zM3 8h18M3 12h18M3 16h18',
    cubo: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5',
    su: 'M6 15l6-6 6 6',
    giu: 'M6 9l6 6 6-6',
    copia: 'M8 8h12v12H8zM4 16V4h12',
  };
</script>

<svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d={P[n] ?? P.oggetto} />
</svg>
