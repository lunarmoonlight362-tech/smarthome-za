// Utility functions untuk manipulasi DOM secara umum
function showElement(id) {
    document.getElementById(id).classList.remove('hidden');
}

function hideElement(id) {
    document.getElementById(id).classList.add('hidden');
}

function updateText(id, text) {
    const el = document.getElementById(id);
    if(el) el.innerText = text;
}
