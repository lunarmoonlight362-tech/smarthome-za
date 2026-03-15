document.getElementById('tamuForm').addEventListener('submit', async function(e) {
    e.preventDefault();

    const nama = document.getElementById('nama').value;
    const nowa = document.getElementById('nowa').value;
    const pesan = document.getElementById('pesan').value;
    const btn = document.getElementById('btnSubmit');

    btn.disabled = true;
    btn.innerHTML = 'Mengirim...';

    try {
        const response = await fetch('/api/tamu', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ nama, nowa, pesan })
        });

        const result = await response.json();

        if (response.ok) {
            alert('Data berhasil disimpan! Anda akan dialihkan ke WhatsApp Admin.');
            // Ganti wa.me tujuan ke nomor admin Anda secara statis atau dinamis
            window.location.href = `https://wa.me/6281234567890?text=Halo%20saya%20${encodeURIComponent(nama)},%20pesan:%20${encodeURIComponent(pesan)}`;
        } else {
            alert('Gagal mengirim data: ' + result.error);
        }
    } catch (err) {
        alert('Terjadi kesalahan jaringan.');
        console.error(err);
    } finally {
        btn.disabled = false;
        btn.innerHTML = 'Kirim & Hubungi via WA';
    }
});
