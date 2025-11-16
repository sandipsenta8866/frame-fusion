document.addEventListener("DOMContentLoaded", () => {
  // DOM Elements
  const canvas = document.getElementById("canvas");
  const ctx = canvas.getContext("2d");
  const uploadButton = document.getElementById("uploadButton");
  const photoUpload = document.getElementById("photoUpload");
  const zoomSlider = document.getElementById("zoomSlider");
  const downloadButton = document.getElementById("downloadButton");
  const frameImage = document.getElementById("frameImage");
  const sliderContainer = document.getElementById("slider-container");
  const resetButton = document.getElementById("resetButton");

  // State variables
  let userImage = null;
  let zoom = 1;
  let offsetX = 0;
  let offsetY = 0;
  let isMouseDown = false;
  let imageWidth = 0;
  let imageHeight = 0;

  // Set canvas size
  function resizeCanvas() {
    canvas.width = 500;
    canvas.height = 500;
  }

  resizeCanvas();

  // Show frame preview on page load
  frameImage.addEventListener("load", () => {
    // Draw frame preview on empty canvas
    if (!userImage) {
      canvas.style.display = "block";
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // Draw a light background
      ctx.fillStyle = "#f0f0f0";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      // Draw instruction text
      ctx.fillStyle = "#999";
      ctx.font = "20px Arial";
      ctx.textAlign = "center";
      ctx.fillText(
        "Upload your photo to see it with the frame",
        canvas.width / 2,
        canvas.height / 2
      );
      // Draw frame on top
      ctx.drawImage(frameImage, 0, 0, canvas.width, canvas.height);
    }
  });

  // Trigger load if image is already cached
  if (frameImage.complete) {
    frameImage.dispatchEvent(new Event("load"));
  }

  // Draw canvas function
  function drawCanvas() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw user image with zoom and pan (centered)
    if (userImage) {
      const scaledWidth = imageWidth * zoom;
      const scaledHeight = imageHeight * zoom;

      // Center the image and apply offset
      const x = (canvas.width - scaledWidth) / 2 + offsetX;
      const y = (canvas.height - scaledHeight) / 2 + offsetY;

      ctx.drawImage(userImage, x, y, scaledWidth, scaledHeight);
    }

    // Draw frame on top
    if (frameImage.complete) {
      ctx.drawImage(frameImage, 0, 0, canvas.width, canvas.height);
    }
  }

  // Upload button click handler
  uploadButton.addEventListener("click", () => {
    photoUpload.click();
  });

  // Photo upload handler
  photoUpload.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      userImage = new Image();
      userImage.onload = () => {
        // Calculate initial image dimensions to fit canvas
        const aspectRatio = userImage.width / userImage.height;
        if (userImage.width > userImage.height) {
          imageWidth = canvas.width;
          imageHeight = canvas.width / aspectRatio;
        } else {
          imageHeight = canvas.height;
          imageWidth = canvas.height * aspectRatio;
        }

        // Reset zoom and pan
        zoom = 1;
        offsetX = 0;
        offsetY = 0;
        zoomSlider.value = 1;

        // Show controls
        canvas.style.display = "block";
        sliderContainer.style.display = "flex";
        downloadButton.style.display = "block";

        // Draw canvas
        drawCanvas();
      };
      userImage.src = event.target.result;
    };
    reader.readAsDataURL(file);
  });

  // Pan with mouse
  let lastX = 0;
  let lastY = 0;

  canvas.addEventListener("mousedown", (e) => {
    isMouseDown = true;
    lastX = e.clientX;
    lastY = e.clientY;
  });

  canvas.addEventListener("mousemove", (e) => {
    if (!isMouseDown || !userImage) return;

    const deltaX = e.clientX - lastX;
    const deltaY = e.clientY - lastY;

    offsetX += deltaX;
    offsetY += deltaY;

    lastX = e.clientX;
    lastY = e.clientY;

    drawCanvas();
  });

  canvas.addEventListener("mouseup", () => {
    isMouseDown = false;
  });

  canvas.addEventListener("mouseleave", () => {
    isMouseDown = false;
  });

  // Zoom slider handler
  zoomSlider.addEventListener("input", (e) => {
    zoom = parseFloat(e.target.value);
    drawCanvas();
  });

  // Reset button handler
  resetButton.addEventListener("click", () => {
    if (!userImage) return;

    // Reset zoom and pan to default
    zoom = 1;
    offsetX = 0;
    offsetY = 0;
    zoomSlider.value = 1;

    // Redraw canvas
    drawCanvas();
  });

  // Mouse wheel zoom handler
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (!userImage) return;

    // Get mouse position relative to canvas
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    // Get current image position
    const scaledWidth = imageWidth * zoom;
    const scaledHeight = imageHeight * zoom;
    const imgX = (canvas.width - scaledWidth) / 2 + offsetX;
    const imgY = (canvas.height - scaledHeight) / 2 + offsetY;

    // Calculate mouse position relative to image center
    const relativeX = mouseX - imgX - scaledWidth / 2;
    const relativeY = mouseY - imgY - scaledHeight / 2;

    // Calculate new zoom
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    const newZoom = Math.max(0.5, Math.min(3, zoom + delta));

    // Adjust offset to zoom from mouse position
    const zoomChange = newZoom / zoom;
    offsetX -= relativeX * (zoomChange - 1);
    offsetY -= relativeY * (zoomChange - 1);

    zoom = newZoom;
    zoomSlider.value = zoom;

    drawCanvas();
  });

  // Download button handler
  downloadButton.addEventListener("click", () => {
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = "frame-fusion-image.png";
    link.click();
  });

  // Frame image load handler
  frameImage.addEventListener("load", () => {
    if (userImage) {
      drawCanvas();
    }
  });
});
