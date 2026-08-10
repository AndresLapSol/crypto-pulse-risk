import streamlit as st
from crypto_riesgos import analizar_noticia

st.set_page_config(page_title="Crypto-Pulse Risk", page_icon="📊", layout="centered")

# ==========================================
# PANEL LATERAL: MECANISMO DE ADQUISICIÓN DE CONOCIMIENTO
# ==========================================
st.sidebar.header("⚙️ Panel de Experto")
st.sidebar.markdown(
    "Ajusta el peso (importancia) de cada variable en el Motor de Inferencia. Esto permite adaptar la IA sin tocar el código.")

# Sliders para que el usuario elija los pesos
peso_eq = st.sidebar.slider("Importancia: Equipo", 0, 100, 40)
peso_seg = st.sidebar.slider("Importancia: Seguridad", 0, 100, 40)
peso_mer = st.sidebar.slider("Importancia: Mercado", 0, 100, 20)

# Normalizamos matemáticamente para que siempre sumen 1.0 internamente (evita errores)
suma = peso_eq + peso_seg + peso_mer
if suma == 0: suma = 1  # Evitamos división por cero si el usuario pone todo a 0

pesos_dinamicos = {
    'equipo': peso_eq / suma,
    'seguridad': peso_seg / suma,
    'mercado': peso_mer / suma
}

# ==========================================
# INTERFAZ PRINCIPAL
# ==========================================
st.title("📊 Crypto-Pulse")
st.subheader("Analista de Riesgo Cripto Transparente")
st.markdown("Introduce la noticia del proyecto para obtener un análisis de riesgo difuso.")

texto_input = st.text_area("Información del proyecto:", height=150,
                           placeholder="Ej: El creador opera bajo un pseudónimo. El código está en proceso de revisión y su volatilidad es del 25%...")

if st.button("Analizar Riesgo", type="primary"):
    if not texto_input.strip():
        st.warning("Por favor, introduce algún texto para analizar.")
    else:
        with st.spinner('Procesando inferencias lógicas...'):

            # Pasamos tanto el texto como los pesos al cerebro
            resultado = analizar_noticia(texto_input, pesos_dinamicos)

            if resultado is None:
                st.info("ℹ️ El sistema no ha detectado palabras clave de riesgo en el texto proporcionado.")
            else:
                st.divider()
                st.subheader("Resultado Global")

                # Barra principal
                porcentaje_total = resultado["porcentaje_total"]
                st.write(f"**Nivel de Peligro Total:** {porcentaje_total}%")
                st.progress(porcentaje_total / 100.0)

                # --- SUB-BARRAS INDIVIDUALES ---
                st.markdown("### 🔍 Desglose de Riesgos Individuales")
                col1, col2, col3 = st.columns(3)

                with col1:
                    st.caption("👤 Equipo")
                    st.progress(resultado["riesgo_equipo"] / 100.0)
                    st.write(f"{resultado['riesgo_equipo']}%")

                with col2:
                    st.caption("🛡️ Seguridad")
                    st.progress(resultado["riesgo_seguridad"] / 100.0)
                    st.write(f"{resultado['riesgo_seguridad']}%")

                with col3:
                    st.caption("📉 Mercado")
                    st.progress(resultado["riesgo_mercado"] / 100.0)
                    st.write(f"{resultado['riesgo_mercado']}%")

                st.divider()

                # Conclusión
                if resultado["estado"] == "DENEGADO":
                    st.error(f"🛑 **CONSEJO: {resultado['estado']}**\n\n{resultado['mensaje']}")
                elif resultado["estado"] == "PRECAUCIÓN":
                    st.warning(f"⚠️ **CONSEJO: {resultado['estado']}**\n\n{resultado['mensaje']}")
                else:
                    st.success(f"✅ **CONSEJO: {resultado['estado']}**\n\n{resultado['mensaje']}")

                # Sistema Glass Box
                with st.expander("Ver Razonamiento Lógico (Caja de Cristal)"):
                    for paso in resultado["bitacora"]:
                        st.markdown(paso)