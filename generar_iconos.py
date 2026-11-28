import os
import tkinter as tk

RUTA_IMAGEN = "costal_navideno.jpg"

SALIDAS = [
    ("icons/icon-192.png", 192),
    ("icons/icon-512.png", 512),
    ("icons/apple-touch-icon.png", 180),
]


def generar_con_pillow(ruta_origen):
    from PIL import Image, ImageOps

    img = Image.open(ruta_origen).convert("RGBA")
    # Encuadre cuadrado centrado con ligero margen para que no se corte el bastón ni el costal
    ancho, alto = img.size
    lado = min(ancho, alto)
    # Tomamos un recorte un poco más alto centrado para abarcar bien el costal y los regalos
    if alto >= ancho:
        top = max(0, (alto - lado) // 2 - int(lado * 0.04))
        left = 0
        box = (left, top, left + lado, min(alto, top + lado))
        img_recorte = img.crop(box)
        if img_recorte.height < lado:
            fondo = Image.new("RGBA", (lado, lado), (247, 240, 224, 255))
            fondo.paste(img_recorte, (0, (lado - img_recorte.height) // 2))
            img_cuadrada = fondo
        else:
            img_cuadrada = img_recorte
    else:
        img_cuadrada = ImageOps.fit(img, (lado, lado), method=Image.Resampling.LANCZOS)

    for destino, tam in SALIDAS:
        os.makedirs(os.path.dirname(destino), exist_ok=True)
        icono = img_cuadrada.resize((tam, tam), Image.Resampling.LANCZOS).convert("RGB")
        icono.save(destino, format="PNG", optimize=True)
        print(f"✅ Generado: {destino} ({tam}x{tam})")


def generar_con_tkinter(ruta_origen):
    # Respaldo sin librerías externas (requiere imagen .png o .gif)
    root = tk.Tk()
    root.withdraw()
    img = tk.PhotoImage(file=ruta_origen)
    ancho, alto = img.width(), img.height()
    lado = min(ancho, alto)

    for destino, tam in SALIDAS:
        os.makedirs(os.path.dirname(destino), exist_ok=True)
        lienzo = tk.PhotoImage(width=tam, height=tam)
        lienzo.put("#F7F0E0", to=(0, 0, tam, tam))

        factor = max(1, round(lado / tam))
        sub = img.subsample(factor, factor)
        x_off = max(0, (tam - sub.width()) // 2)
        y_off = max(0, (tam - sub.height()) // 2)
        lienzo.tk.call(lienzo, "copy", sub, "-to", x_off, y_off)
        lienzo.write(destino, format="png")
        print(f"✅ Generado (tkinter): {destino} ({tam}x{tam})")

    root.destroy()


def main():
    if not os.path.exists(RUTA_IMAGEN):
        print(f"❌ No encontré '{RUTA_IMAGEN}' en la carpeta del proyecto.")
        print("Guarda la imagen ahí con ese nombre y vuelve a correr el script.")
        return

    try:
        generar_con_pillow(RUTA_IMAGEN)
    except ImportError:
        print("Nota: Pillow no está instalado. Puedes instalarlo con: pip install Pillow")
        if RUTA_IMAGEN.lower().endswith((".png", ".gif")):
            generar_con_tkinter(RUTA_IMAGEN)
        else:
            print("Para convertir .jpg sin Pillow, ejecuta en terminal: pip install Pillow")


if __name__ == "__main__":
    main()