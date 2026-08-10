import collections
import re

if not hasattr(collections, 'Mapping'):
    import collections.abc
    collections.Mapping = collections.abc.Mapping
    collections.MutableMapping = collections.abc.MutableMapping
    collections.Sequence = collections.abc.Sequence
    collections.Iterable = collections.abc.Iterable

from experta import *

class HechoMercado(Fact):
    pass

class AnalistaCripto(KnowledgeEngine):
    # AHORA EL MOTOR RECIBE LOS PESOS AL ARRANCAR
    def __init__(self, pesos):
        super().__init__()
        self.bitacora = []
        self.riesgos = {}
        self.resultado = None
        self.pesos = pesos

    @Rule(HechoMercado(opacidad_equipo=MATCH.opacidad), salience=10)
    def regla_equipo(self, opacidad):
        self.riesgos['equipo'] = opacidad
        self.bitacora.append(f"- Equipo Fundador: Alerta de ocultamiento al {int(opacidad * 100)}%.")

    @Rule(HechoMercado(inseguridad_codigo=MATCH.inseguridad), salience=10)
    def regla_auditoria(self, inseguridad):
        self.riesgos['seguridad'] = inseguridad
        self.bitacora.append(f"- Seguridad Técnica: Alerta por falta de revisión al {int(inseguridad * 100)}%.")

    @Rule(HechoMercado(volatilidad=MATCH.v), salience=10)
    def regla_volatilidad(self, v):
        if v <= 10: certeza = 0.0
        elif v >= 40: certeza = 1.0
        else: certeza = (v - 10) / (40 - 10)

        self.riesgos['mercado'] = certeza
        self.bitacora.append(f"- Comportamiento del Mercado: Nivel de inestabilidad al {int(certeza * 100)}%.")

    @Rule(salience=-1)
    def conclusion_difusa(self):
        if not self.riesgos:
            return

        r_eq = self.riesgos.get('equipo', 0.0)
        r_seg = self.riesgos.get('seguridad', 0.0)
        r_mer = self.riesgos.get('mercado', 0.0)

        # CÁLCULO PONDERADO CON LOS PESOS DEL USUARIO (PANEL DE EXPERTO)
        riesgo_total = (r_eq * self.pesos['equipo']) + (r_seg * self.pesos['seguridad']) + (r_mer * self.pesos['mercado'])
        porcentaje_final = int(riesgo_total * 100)

        if porcentaje_final >= 75:
            estado = "DENEGADO"
            mensaje = "El proyecto tiene demasiadas 'banderas rojas'. Altamente probable que sea una estafa (Rug-pull) o colapse."
        elif porcentaje_final >= 40:
            estado = "PRECAUCIÓN"
            mensaje = "El proyecto presenta deficiencias serias. Invierta solo el dinero que esté dispuesto a perder."
        else:
            estado = "ACEPTABLE"
            mensaje = "El proyecto cumple con los estándares básicos de transparencia y seguridad."

        # AÑADIMOS LOS RIESGOS INDIVIDUALES AL PAQUETE DE DATOS
        self.resultado = {
            "porcentaje_total": porcentaje_final,
            "riesgo_equipo": int(r_eq * 100),
            "riesgo_seguridad": int(r_seg * 100),
            "riesgo_mercado": int(r_mer * 100),
            "bitacora": self.bitacora,
            "estado": estado,
            "mensaje": mensaje
        }
        self.halt()

# LA FUNCIÓN AHORA PIDE LOS PESOS COMO SEGUNDO PARÁMETRO
def analizar_noticia(entrada_texto, pesos_dinamicos):
    engine = AnalistaCripto(pesos_dinamicos)
    engine.reset()

    noticia = entrada_texto.lower().replace('á', 'a').replace('é', 'e').replace('í', 'i').replace('ó', 'o').replace('ú', 'u')
    hechos_extraidos = {}

    if any(p in noticia for p in ["anonimo", "oculta", "sin identificar", "ocultan su identidad"]):
        hechos_extraidos['opacidad_equipo'] = 1.0
    elif any(p in noticia for p in ["pseudonimo", "dudoso", "poco conocido"]):
        hechos_extraidos['opacidad_equipo'] = 0.5
    elif any(p in noticia for p in ["publico", "conocido", "transparente"]):
        hechos_extraidos['opacidad_equipo'] = 0.0

    if any(p in noticia for p in ["sin auditoria", "no auditado", "opaco", "sin revision", "sin revision tecnica"]):
        hechos_extraidos['inseguridad_codigo'] = 1.0
    elif any(p in noticia for p in ["auditoria parcial", "revision basica", "en proceso"]):
        hechos_extraidos['inseguridad_codigo'] = 0.5
    elif any(p in noticia for p in ["auditado", "codigo seguro", "inspeccionado"]):
        hechos_extraidos['inseguridad_codigo'] = 0.0

    if any(v in noticia for v in ["volatilidad", "movido", "oscilacion fuerte"]):
        numeros = re.findall(r'\d+', noticia)
        if numeros:
            hechos_extraidos['volatilidad'] = float(numeros[0])
        elif "extrema" in noticia or "fuerte" in noticia:
            hechos_extraidos['volatilidad'] = 50.0
        else:
            hechos_extraidos['volatilidad'] = 20.0

    if hechos_extraidos:
        engine.declare(HechoMercado(**hechos_extraidos))
        engine.run()
        return engine.resultado
    else:
        return None