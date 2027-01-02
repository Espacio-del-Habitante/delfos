# Cuenta — funciones pendientes

El rediseño de Cuenta usa solo flujos que ya existen. Estos recursos del paquete 3D no abren una función nueva:

| Recurso | Por qué no está en la pantalla principal |
| --- | --- |
| `invitation` | No hay invitaciones al hogar. |
| `household-members` | Se usa en la administración del hogar, sin alta ni baja de integrantes. |
| `notifications` | Los recordatorios de vencimiento se gestionan en Mercado, no hay preferencias de avisos en Cuenta. |
| `support` | No hay canal de ayuda ni comentarios. El recorrido sigue en Ajustes. |
| `device-sync` | Aparece en Datos y respaldo. La sincronización con Delfos sigue apagada por feature flag. |
| `household-created` | El hogar se crea en el bootstrap; no hay una pantalla de confirmación aparte. |
| `profile` | El avatar sigue siendo de iniciales. |

La configuración del proveedor de IA y la clave de acceso siguen en Ajustes, detrás del engranaje, con la clave enmascarada. No aparecen en la pantalla principal de Cuenta ni en los atajos del modo invitado.
