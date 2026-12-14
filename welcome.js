(() => {
  const screen = document.getElementById("launch-screen");
  const enter = document.getElementById("launch-enter");
  if (!screen || !enter) return;
  const closeWelcome = () => {
    screen.classList.add("is-leaving");
    window.setTimeout(() => screen.remove(), 600);
  };
  enter.addEventListener("click", closeWelcome);
  document.addEventListener("keydown", event => {
    if (event.key === "Enter" && screen.isConnected) closeWelcome();
  });
})();