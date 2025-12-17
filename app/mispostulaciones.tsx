// app/mispostulaciones.tsx
import { useRouter } from 'expo-router';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  where
} from 'firebase/firestore';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from 'react-native';
import { auth, db } from '../src/firebase/firebase';

type Postulacion = {
  id: string;
  vacanteId: string;
  estudianteId: string;
  empresaId: string;
  fechaPostulacion: any;
  estado: 'pendiente' | 'revisado' | 'entrevista' | 'rechazado' | 'contratado';
  ultimaActualizacion: any;
  mensajeEmpresa?: string;
  notas?: string;
  mensajePersonalizado?: string;
  cvSeleccionado: string;
  activa: boolean;
  
  vacante?: {
    titulo: string;
    empresa: string;
    empresaLogo?: string;
    ubicacion: string;
    tipo: string;
    salario?: string;
    fechaPublicacion: any;
  };
};

const MisPostulacionesScreen = () => {
  const router = useRouter();
  const [postulaciones, setPostulaciones] = useState<Postulacion[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'todas' | 'pendiente' | 'entrevista' | 'rechazado' | 'contratado'>('todas');
  const [mounted, setMounted] = useState(false);
  const [showContrataciones, setShowContrataciones] = useState(false);

  // 🔥 SOLUCIÓN: Esperar a que el componente esté montado
  useEffect(() => {
    setMounted(true);
    loadPostulacionesReales();
  }, []);

  // 🔥 ESCUCHA EN TIEMPO REAL
  useEffect(() => {
    if (!mounted || !auth.currentUser) return;

    // Configurar escucha en tiempo real para postulaciones
    const user = auth.currentUser;
    const postulacionesQuery = query(
      collection(db, 'postulaciones'),
      where('estudianteId', '==', user.uid),
      where('activa', '==', true),
      orderBy('fechaPostulacion', 'desc')
    );

    // Escuchar cambios en tiempo real
    const unsubscribe = onSnapshot(postulacionesQuery, (snapshot) => {
      console.log('🔄 Cambio detectado en postulaciones');
      
      snapshot.docChanges().forEach((change) => {
        const data = change.doc.data();
        console.log('📈 Cambio en postulación:', {
          id: change.doc.id,
          tipo: change.type,
          estado: data.estado,
          fecha: data.ultimaActualizacion
        });

        // Si hay cambios, recargar los datos
        if (change.type === 'modified') {
          console.log('🔄 Recargando postulaciones por cambio...');
          loadPostulacionesReales();
        }
      });
    }, (error) => {
      console.error('❌ Error en escucha en tiempo real:', error);
    });

    // Limpiar la suscripción al desmontar
    return () => unsubscribe();
  }, [mounted]);

  const loadPostulacionesReales = async () => {
    try {
      const user = auth.currentUser;
      if (!user) {
        router.replace('/login');
        return;
      }

      console.log('🔄 Cargando postulaciones para usuario:', user.uid);

      // 1. Obtener postulaciones del usuario
      const postulacionesQuery = query(
        collection(db, 'postulaciones'),
        where('estudianteId', '==', user.uid),
        where('activa', '==', true),
        orderBy('fechaPostulacion', 'desc')
      );
      
      const postulacionesSnapshot = await getDocs(postulacionesQuery);
      console.log('📄 Postulaciones encontradas:', postulacionesSnapshot.size);

      if (postulacionesSnapshot.empty) {
        console.log('📭 No hay postulaciones para este usuario');
        setPostulaciones([]);
        return;
      }

      // 2. Obtener datos completos de cada postulación
      const postulacionesCompletas: Postulacion[] = [];
      
      for (const docSnap of postulacionesSnapshot.docs) {
        try {
          const postulacionData = docSnap.data();
          console.log('📋 Procesando postulación:', docSnap.id, 'Estado:', postulacionData.estado);
          
          let vacanteInfo = null;

          // Obtener datos de la vacante
          if (postulacionData.vacanteId) {
            console.log('🔍 Buscando vacante:', postulacionData.vacanteId);
            const vacanteDoc = await getDoc(doc(db, 'vacantes', postulacionData.vacanteId));
            
            if (vacanteDoc.exists()) {
              const vacanteData = vacanteDoc.data();
              console.log('✅ Vacante encontrada:', vacanteData.titulo);
              
              // Obtener datos de la empresa
              let empresaNombre = 'Empresa';
              let empresaLogo = 'https://via.placeholder.com/40';
              
              if (postulacionData.empresaId) {
                const empresaDoc = await getDoc(doc(db, 'empresas', postulacionData.empresaId));
                if (empresaDoc.exists()) {
                  const empresaData = empresaDoc.data();
                  empresaNombre = empresaData.nombre || vacanteData.empresaNombre || 'Empresa';
                  empresaLogo = empresaData.logo || vacanteData.empresaLogo || 'https://via.placeholder.com/40';
                  
                  // Si hay mensaje de la empresa, también lo obtenemos
                  if (empresaData.nombre && postulacionData.estado === 'entrevista') {
                    postulacionData.mensajeEmpresa = `Entrevista programada por ${empresaData.nombre}`;
                  }
                }
              }

              vacanteInfo = {
                titulo: vacanteData.titulo || 'Título no disponible',
                empresa: empresaNombre,
                empresaLogo: empresaLogo,
                ubicacion: vacanteData.ubicacion || 'Ubicación no especificada',
                tipo: vacanteData.tipo || 'Tipo no especificado',
                salario: vacanteData.salarioMin && vacanteData.salarioMax 
                  ? `$${vacanteData.salarioMin} - $${vacanteData.salarioMax} ${vacanteData.moneda || 'USD'}`
                  : 'Salario no especificado',
                fechaPublicacion: vacanteData.fechaPublicacion,
              };
            } else {
              console.log('❌ Vacante no encontrada con ID:', postulacionData.vacanteId);
            }
          }

          const postulacionCompleta: Postulacion = {
            id: docSnap.id,
            vacanteId: postulacionData.vacanteId,
            estudianteId: postulacionData.estudianteId,
            empresaId: postulacionData.empresaId,
            fechaPostulacion: postulacionData.fechaPostulacion,
            estado: postulacionData.estado || 'pendiente',
            ultimaActualizacion: postulacionData.ultimaActualizacion || postulacionData.fechaPostulacion,
            mensajeEmpresa: postulacionData.mensajeEmpresa || 
              (postulacionData.estado === 'entrevista' ? 'Se ha programado una entrevista' : 
               postulacionData.estado === 'contratado' ? '¡Felicitaciones! Has sido contratado' :
               postulacionData.estado === 'rechazado' ? 'Tu aplicación ha sido revisada' :
               'Tu aplicación está siendo revisada'),
            mensajePersonalizado: postulacionData.mensajePersonalizado,
            cvSeleccionado: postulacionData.cvSeleccionado,
            activa: postulacionData.activa !== false,
            vacante: vacanteInfo
          };

          console.log('📝 Postulación procesada:', {
            id: docSnap.id,
            estado: postulacionCompleta.estado,
            mensaje: postulacionCompleta.mensajeEmpresa
          });

          postulacionesCompletas.push(postulacionCompleta);
          
        } catch (error) {
          console.error('❌ Error procesando postulación:', docSnap.id, error);
        }
      }

      console.log('✅ Postulaciones cargadas exitosamente:', postulacionesCompletas.length);
      console.log('📊 Estados encontrados:', postulacionesCompletas.map(p => ({
        id: p.id,
        estado: p.estado,
        mensaje: p.mensajeEmpresa
      })));

      setPostulaciones(postulacionesCompletas);

    } catch (error: any) {
      console.error('❌ Error cargando postulaciones:', error);
      Alert.alert('Error', 'No se pudieron cargar las postulaciones: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const getEstadoColor = (estado: string) => {
    switch (estado) {
      case 'pendiente':
        return '#ffc107';
      case 'revisado':
        return '#17a2b8';
      case 'entrevista':
        return '#28a745';
      case 'rechazado':
        return '#dc3545';
      case 'contratado':
        return '#007bff';
      default:
        return '#6c757d';
    }
  };

  const getEstadoText = (estado: string) => {
    switch (estado) {
      case 'pendiente':
        return 'Pendiente';
      case 'revisado':
        return 'Revisado';
      case 'entrevista':
        return 'Entrevista';
      case 'rechazado':
        return 'Rechazado';
      case 'contratado':
        return 'Contratado';
      default:
        return estado;
    }
  };

  const getEstadoMessage = (estado: string, mensajeEmpresa?: string) => {
    if (mensajeEmpresa) return mensajeEmpresa;
    
    switch (estado) {
      case 'pendiente':
        return 'Tu aplicación está siendo revisada por la empresa';
      case 'revisado':
        return 'La empresa ha revisado tu aplicación';
      case 'entrevista':
        return '¡Te han invitado a una entrevista! Revisa los detalles';
      case 'contratado':
        return '¡Felicitaciones! Has sido contratado para este puesto';
      case 'rechazado':
        return 'Gracias por tu interés. La empresa ha decidido seguir con otros candidatos';
      default:
        return 'Estado de tu aplicación';
    }
  };

  const formatTime = (timestamp: any) => {
    if (!timestamp) return 'Fecha no disponible';
    
    const fecha = timestamp.toDate();
    const now = new Date();
    const diffMs = now.getTime() - fecha.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return 'Ahora';
    if (diffMins < 60) return `Hace ${diffMins} min`;
    if (diffHours < 24) return `Hace ${diffHours} h`;
    if (diffDays === 1) return 'Ayer';
    if (diffDays < 7) return `Hace ${diffDays} días`;
    if (diffDays < 30) return `Hace ${Math.floor(diffDays / 7)} sem`;
    
    return fecha.toLocaleDateString('es-ES');
  };

  const formatDateFull = (timestamp: any) => {
    if (!timestamp) return 'Fecha no disponible';
    const fecha = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return fecha.toLocaleDateString('es-ES', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getPostulantesText = () => {
    // Simulamos por ahora
    return `2 postulantes`;
  };

  // 🔥 SOLUCIÓN: Solo navegar si está montado
  const handlePostulacionPress = (postulacion: Postulacion) => {
    if (mounted) {
      router.push(`/detalles-postulacion?id=${postulacion.id}`);
    }
  };

  const handleVacantePress = (vacanteId: string) => {
    if (mounted) {
      router.push(`/job-details?id=${vacanteId}`);
    }
  };

  const handleVerContrato = (postulacion: Postulacion) => {
    // Aquí puedes navegar a una pantalla de detalles del contrato
    if (mounted) {
      router.push({
        pathname: '/detalles-contrato',
        params: { 
          id: postulacion.id,
          titulo: postulacion.vacante?.titulo || 'Contrato',
          empresa: postulacion.vacante?.empresa || 'Empresa',
          fecha: formatDateFull(postulacion.ultimaActualizacion)
        }
      });
    }
  };

  const filteredPostulaciones = postulaciones.filter(postulacion => {
    if (activeFilter === 'todas') return true;
    return postulacion.estado === activeFilter;
  });

  const contrataciones = postulaciones.filter(p => p.estado === 'contratado');
  const stats = {
    total: postulaciones.length,
    pendientes: postulaciones.filter(p => p.estado === 'pendiente').length,
    entrevistas: postulaciones.filter(p => p.estado === 'entrevista').length,
    rechazados: postulaciones.filter(p => p.estado === 'rechazado').length,
    contratados: contrataciones.length,
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadPostulacionesReales();
    setRefreshing(false);
  };

  // 🔥 SOLUCIÓN: Mostrar loading hasta que esté montado
  if (loading || !mounted) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#d90429" />
        <Text style={styles.loadingText}>Cargando postulaciones...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        {/* Logo de texto arriba del título */}
        <View style={styles.logoContainer}>
          <Image
            source={require('../assets/images/logo-texto.png')}
            style={styles.headerLogoTexto}
            resizeMode="contain"
          />
        </View>
        
        <View style={styles.headerContent}>
          <Text style={styles.headerTitle}>Mis Postulaciones</Text>
          <Text style={styles.headerSubtitle}>
            {stats.total} postulación{stats.total !== 1 ? 'es' : ''} en total
          </Text>
        </View>
      </View>

      {/* Estadísticas rápidas - CONTRATACIONES PRIMERO */}
      <View style={styles.statsContainer}>
        <TouchableOpacity 
          style={[styles.statItem, stats.contratados > 0 && styles.statContratadoHighlight]}
          onPress={() => {
            if (stats.contratados > 0) {
              setShowContrataciones(!showContrataciones);
              setActiveFilter('todas');
            }
          }}
        >
          <Text style={[styles.statNumber, styles.statContratado]}>
            {stats.contratados}
          </Text>
          <Text style={styles.statLabel}>
            {stats.contratados > 0 ? '🎉 Contrataciones' : 'Contrataciones'}
          </Text>
        </TouchableOpacity>
        <View style={styles.statItem}>
          <Text style={[styles.statNumber, styles.statPending]}>{stats.pendientes}</Text>
          <Text style={styles.statLabel}>Pendientes</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={[styles.statNumber, styles.statInterview]}>{stats.entrevistas}</Text>
          <Text style={styles.statLabel}>Entrevistas</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={[styles.statNumber, styles.statRejected]}>{stats.rechazados}</Text>
          <Text style={styles.statLabel}>Rechazados</Text>
        </View>
      </View>

      {/* Banner de Felicitación si hay contrataciones */}
      {stats.contratados > 0 && (
        <TouchableOpacity 
          style={styles.contratacionesBanner}
          onPress={() => {
            setShowContrataciones(!showContrataciones);
            setActiveFilter('todas');
          }}
        >
          <Text style={styles.contratacionesBannerText}>
            🎉 ¡Tienes {stats.contratados} contratación{stats.contratados !== 1 ? 'es' : ''}! 
            {showContrataciones ? ' (Ocultar)' : ' (Ver detalles)'}
          </Text>
        </TouchableOpacity>
      )}

      {/* Sección de Contrataciones (expandible) */}
      {showContrataciones && contrataciones.length > 0 && (
        <View style={styles.contratacionesSection}>
          <View style={styles.contratacionesHeader}>
            <Text style={styles.contratacionesTitle}>
              🎉 Mis Contrataciones
            </Text>
            <Text style={styles.contratacionesSubtitle}>
              ¡Felicidades! Has sido contratado en {contrataciones.length} puesto{contrataciones.length !== 1 ? 's' : ''}
            </Text>
          </View>

          <ScrollView 
            horizontal 
            style={styles.contratacionesList}
            showsHorizontalScrollIndicator={false}
          >
            {contrataciones.map((postulacion) => (
              <View key={postulacion.id} style={styles.contratacionCard}>
                <View style={styles.contratacionHeader}>
                  <Image
                    source={{ uri: postulacion.vacante?.empresaLogo || 'https://via.placeholder.com/40' }}
                    style={styles.contratacionLogo}
                  />
                  <View style={styles.contratacionInfo}>
                    <Text style={styles.contratacionEmpresa}>
                      {postulacion.vacante?.empresa || 'Empresa'}
                    </Text>
                    <Text style={styles.contratacionPuesto}>
                      {postulacion.vacante?.titulo || 'Puesto'}
                    </Text>
                  </View>
                </View>

                <View style={styles.contratacionDetails}>
                  <Text style={styles.contratacionDetail}>
                    📍 {postulacion.vacante?.ubicacion || 'Ubicación no especificada'}
                  </Text>
                  <Text style={styles.contratacionDetail}>
                    ⏱️ {postulacion.vacante?.tipo || 'Tipo no especificado'}
                  </Text>
                  {postulacion.vacante?.salario && (
                    <Text style={styles.contratacionDetail}>
                      💰 {postulacion.vacante.salario}
                    </Text>
                  )}
                  <Text style={styles.contratacionDetail}>
                    📅 Contratado: {formatDateFull(postulacion.ultimaActualizacion)}
                  </Text>
                </View>

                <View style={styles.contratacionActions}>
                  <TouchableOpacity 
                    style={styles.verContratoButton}
                    onPress={() => handleVerContrato(postulacion)}
                  >
                    <Text style={styles.verContratoButtonText}>📄 Ver Contrato</Text>
                  </TouchableOpacity>
                  
                  <TouchableOpacity 
                    style={styles.contactarButton}
                    onPress={() => {
                      // Aquí podrías agregar funcionalidad para contactar a la empresa
                      Alert.alert(
                        'Contactar Empresa',
                        `¿Deseas contactar a ${postulacion.vacante?.empresa || 'la empresa'}?`,
                        [
                          { text: 'Cancelar', style: 'cancel' },
                          { text: 'Contactar', onPress: () => {
                            // Navegar a pantalla de mensajes o abrir email
                          }}
                        ]
                      );
                    }}
                  >
                    <Text style={styles.contactarButtonText}>📞 Contactar</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Filtros - AHORA INCLUYE CONTRATADOS */}
      <ScrollView horizontal style={styles.filterScroll} showsHorizontalScrollIndicator={false}>
        <View style={styles.filterContainer}>
          {[
            { key: 'todas' as const, label: 'Todas' },
            { key: 'pendiente' as const, label: 'Pendientes' },
            { key: 'entrevista' as const, label: 'Entrevistas' },
            { key: 'rechazado' as const, label: 'Rechazados' },
            { key: 'contratado' as const, label: 'Contratados' }
          ].map((filter) => (
            <TouchableOpacity
              key={filter.key}
              style={[
                styles.filterButton,
                activeFilter === filter.key && styles.filterButtonActive,
                filter.key === 'contratado' && styles.filterButtonContratado
              ]}
              onPress={() => {
                setActiveFilter(filter.key);
                if (filter.key === 'contratado') {
                  setShowContrataciones(true);
                }
              }}
            >
              <Text style={[
                styles.filterText,
                activeFilter === filter.key && styles.filterTextActive
              ]}>
                {filter.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {/* Lista de Postulaciones */}
      <ScrollView
        style={styles.postulacionesList}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {filteredPostulaciones.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyStateIcon}>
              {activeFilter === 'contratado' ? '🎉' : '📋'}
            </Text>
            <Text style={styles.emptyStateTitle}>
              {activeFilter === 'todas' 
                ? 'No hay postulaciones' 
                : activeFilter === 'contratado'
                ? 'No hay contrataciones aún'
                : `No hay postulaciones ${activeFilter}s`
              }
            </Text>
            <Text style={styles.emptyStateText}>
              {activeFilter === 'todas' 
                ? 'Cuando te postules a empleos, aparecerán aquí.'
                : activeFilter === 'contratado'
                ? '¡Sigue postulándote! Pronto tendrás ofertas de trabajo.'
                : `No tienes postulaciones con estado "${activeFilter}"`
              }
            </Text>
            {activeFilter !== 'contratado' && (
              <TouchableOpacity 
                style={styles.browseJobsButton}
                onPress={() => mounted && router.push('/home')}
              >
                <Text style={styles.browseJobsText}>Buscar Empleos</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          filteredPostulaciones.map((postulacion) => (
            <View key={postulacion.id} style={styles.postulacionCard}>
              {/* Header de la postulación */}
              <View style={styles.postulacionHeader}>
                <TouchableOpacity 
                  style={styles.vacanteInfo}
                  onPress={() => handleVacantePress(postulacion.vacanteId)}
                >
                  <Image
                    source={{ uri: postulacion.vacante?.empresaLogo || 'https://via.placeholder.com/40' }}
                    style={styles.empresaLogo}
                  />
                  <View style={styles.vacanteDetails}>
                    <Text style={styles.vacanteTitle}>
                      {postulacion.vacante?.titulo || 'Vacante no disponible'}
                    </Text>
                    <Text style={styles.empresaName}>
                      {postulacion.vacante?.empresa || 'Empresa no disponible'}
                    </Text>
                  </View>
                </TouchableOpacity>
                
                <View style={styles.estadoContainer}>
                  <View 
                    style={[
                      styles.estadoBadge,
                      { backgroundColor: getEstadoColor(postulacion.estado) }
                    ]}
                  >
                    <Text style={styles.estadoText}>
                      {getEstadoText(postulacion.estado)}
                    </Text>
                  </View>
                  <Text style={styles.postulantesText}>
                    {getPostulantesText()}
                  </Text>
                </View>
              </View>

              {/* Detalles de la vacante */}
              {postulacion.vacante && (
                <View style={styles.vacanteMeta}>
                  <Text style={styles.vacanteMetaItem}>📍 {postulacion.vacante.ubicacion}</Text>
                  <Text style={styles.vacanteMetaItem}>⏱️ {postulacion.vacante.tipo}</Text>
                  {postulacion.vacante.salario && (
                    <Text style={styles.vacanteMetaItem}>💰 {postulacion.vacante.salario}</Text>
                  )}
                </View>
              )}

              {/* Información de la postulación */}
              <View style={styles.postulacionInfo}>
                <View style={styles.postulacionMeta}>
                  <Text style={styles.postulacionDate}>
                    📅 Postulaste {formatTime(postulacion.fechaPostulacion)}
                  </Text>
                  <Text style={styles.actualizacionDate}>
                    🔄 {formatTime(postulacion.ultimaActualizacion)}
                  </Text>
                </View>

                {/* Mensaje de estado */}
                <View style={[
                  styles.mensajeContainer,
                  postulacion.estado === 'contratado' && styles.mensajeContratado,
                  postulacion.estado === 'entrevista' && styles.mensajeEntrevista,
                  postulacion.estado === 'rechazado' && styles.mensajeRechazado
                ]}>
                  <Text style={[
                    styles.mensajeLabel,
                    postulacion.estado === 'contratado' && styles.mensajeLabelContratado,
                    postulacion.estado === 'entrevista' && styles.mensajeLabelEntrevista,
                    postulacion.estado === 'rechazado' && styles.mensajeLabelRechazado
                  ]}>
                    {postulacion.estado === 'contratado' ? '🎉 ¡Contratado!' : 
                     postulacion.estado === 'entrevista' ? '📅 Entrevista' :
                     postulacion.estado === 'rechazado' ? '❌ Estado' : 
                     '📋 Estado de tu aplicación'}
                  </Text>
                  <Text style={styles.mensajeText}>
                    {getEstadoMessage(postulacion.estado, postulacion.mensajeEmpresa)}
                  </Text>
                  {postulacion.estado === 'entrevista' && postulacion.mensajeEmpresa?.includes('fecha') && (
                    <Text style={styles.entrevistaDate}>
                      ⏰ Fecha: {formatTime(postulacion.ultimaActualizacion)}
                    </Text>
                  )}
                </View>

                {postulacion.mensajePersonalizado && (
                  <View style={[styles.mensajeContainer, styles.mensajePersonalizadoContainer]}>
                    <Text style={[styles.mensajeLabel, styles.mensajeLabelPersonalizado]}>
                      ✉️ Tu mensaje a la empresa:
                    </Text>
                    <Text style={styles.mensajeText}>{postulacion.mensajePersonalizado}</Text>
                  </View>
                )}

                {/* Acciones - ESPECIAL PARA CONTRATADOS */}
                <View style={styles.actionsContainer}>
                  {postulacion.estado === 'contratado' ? (
                    <>
                      <TouchableOpacity 
                        style={[styles.detallesButton, styles.contratoButton]}
                        onPress={() => handleVerContrato(postulacion)}
                      >
                        <Text style={styles.detallesButtonText}>📄 Ver Contrato</Text>
                      </TouchableOpacity>
                      
                      <TouchableOpacity 
                        style={[styles.vacanteButton, styles.contactarEmpresaButton]}
                        onPress={() => {
                          Alert.alert(
                            'Contactar Empresa',
                            `¿Deseas contactar a ${postulacion.vacante?.empresa || 'la empresa'} sobre tu contrato?`,
                            [
                              { text: 'Cancelar', style: 'cancel' },
                              { text: 'Contactar', onPress: () => {
                                // Navegar a pantalla de mensajes
                              }}
                            ]
                          );
                        }}
                      >
                        <Text style={styles.vacanteButtonText}>📞 Contactar</Text>
                      </TouchableOpacity>
                    </>
                  ) : (
                    <>
                      <TouchableOpacity 
                        style={styles.detallesButton}
                        onPress={() => handlePostulacionPress(postulacion)}
                      >
                        <Text style={styles.detallesButtonText}>Ver detalles</Text>
                      </TouchableOpacity>
                      
                      <TouchableOpacity 
                        style={styles.vacanteButton}
                        onPress={() => handleVacantePress(postulacion.vacanteId)}
                      >
                        <Text style={styles.vacanteButtonText}>Ver vacante</Text>
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
};

// ESTILOS ACTUALIZADOS CON SECCIÓN DE CONTRATACIONES
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: '#666',
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 20,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e9ecef',
    position: 'relative',
  },
  logoContainer: {
    position: 'absolute',
    top: 10,
    left: 0,
    right: 0,
    alignItems: 'center',
    marginBottom: 16,
  },
  headerLogoTexto: {
    width: 150,
    height: 110,
  },
  headerContent: {
    marginTop: 70,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#212529',
    textAlign: 'center',
  },
  headerSubtitle: {
    fontSize: 16,
    color: '#6c757d',
    marginTop: 4,
    textAlign: 'center',
  },
  statsContainer: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#e9ecef',
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statContratadoHighlight: {
    backgroundColor: '#e7f3ff',
    borderRadius: 12,
    paddingVertical: 8,
  },
  statNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#212529',
  },
  statContratado: {
    color: '#007bff',
  },
  statPending: {
    color: '#ffc107',
  },
  statInterview: {
    color: '#28a745',
  },
  statRejected: {
    color: '#dc3545',
  },
  statLabel: {
    fontSize: 12,
    color: '#6c757d',
    marginTop: 4,
  },
  contratacionesBanner: {
    backgroundColor: '#007bff',
    padding: 16,
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  contratacionesBannerText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  contratacionesSection: {
    backgroundColor: '#fff',
    margin: 16,
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  contratacionesHeader: {
    marginBottom: 16,
  },
  contratacionesTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#212529',
    marginBottom: 4,
  },
  contratacionesSubtitle: {
    fontSize: 14,
    color: '#6c757d',
  },
  contratacionesList: {
    flexDirection: 'row',
  },
  contratacionCard: {
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    padding: 16,
    marginRight: 12,
    minWidth: 280,
    borderWidth: 1,
    borderColor: '#e9ecef',
  },
  contratacionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  contratacionLogo: {
    width: 40,
    height: 40,
    borderRadius: 8,
    marginRight: 12,
  },
  contratacionInfo: {
    flex: 1,
  },
  contratacionEmpresa: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#212529',
    marginBottom: 2,
  },
  contratacionPuesto: {
    fontSize: 14,
    color: '#6c757d',
  },
  contratacionDetails: {
    marginBottom: 12,
  },
  contratacionDetail: {
    fontSize: 12,
    color: '#495057',
    marginBottom: 4,
  },
  contratacionActions: {
    flexDirection: 'row',
    gap: 8,
  },
  verContratoButton: {
    flex: 1,
    backgroundColor: '#007bff',
    paddingVertical: 8,
    borderRadius: 6,
    alignItems: 'center',
  },
  verContratoButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  contactarButton: {
    flex: 1,
    backgroundColor: '#28a745',
    paddingVertical: 8,
    borderRadius: 6,
    alignItems: 'center',
  },
  contactarButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  filterScroll: {
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e9ecef',
  },
  filterContainer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  filterButton: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
    marginRight: 10,
    backgroundColor: '#f8f9fa',
    borderWidth: 1,
    borderColor: '#e9ecef',
  },
  filterButtonActive: {
    backgroundColor: '#d90429',
    borderColor: '#d90429',
  },
  filterButtonContratado: {
    borderColor: '#007bff',
  },
  filterText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#495057',
  },
  filterTextActive: {
    color: '#fff',
  },
  postulacionesList: {
    flex: 1,
    padding: 20,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyStateIcon: {
    fontSize: 64,
    marginBottom: 16,
    opacity: 0.5,
  },
  emptyStateTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#6c757d',
    marginBottom: 8,
    textAlign: 'center',
  },
  emptyStateText: {
    fontSize: 14,
    color: '#6c757d',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  browseJobsButton: {
    backgroundColor: '#d90429',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  browseJobsText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  postulacionCard: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e9ecef',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  postulacionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  vacanteInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  empresaLogo: {
    width: 40,
    height: 40,
    borderRadius: 8,
    marginRight: 12,
  },
  vacanteDetails: {
    flex: 1,
  },
  vacanteTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#212529',
    marginBottom: 2,
  },
  empresaName: {
    fontSize: 14,
    color: '#6c757d',
  },
  estadoContainer: {
    alignItems: 'flex-end',
  },
  estadoBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 4,
  },
  estadoText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#fff',
  },
  postulantesText: {
    fontSize: 10,
    color: '#6c757d',
  },
  vacanteMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 12,
  },
  vacanteMetaItem: {
    fontSize: 12,
    color: '#495057',
    marginRight: 16,
    marginBottom: 4,
  },
  postulacionInfo: {
    borderTopWidth: 1,
    borderTopColor: '#f1f3f4',
    paddingTop: 12,
  },
  postulacionMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  postulacionDate: {
    fontSize: 12,
    color: '#495057',
  },
  actualizacionDate: {
    fontSize: 12,
    color: '#6c757d',
  },
  mensajeContainer: {
    backgroundColor: '#f8f9fa',
    padding: 12,
    borderRadius: 8,
    marginBottom: 12,
    borderLeftWidth: 3,
    borderLeftColor: '#007bff',
  },
  mensajeContratado: {
    backgroundColor: '#d4edda',
    borderLeftColor: '#28a745',
  },
  mensajeEntrevista: {
    backgroundColor: '#d1ecf1',
    borderLeftColor: '#17a2b8',
  },
  mensajeRechazado: {
    backgroundColor: '#f8d7da',
    borderLeftColor: '#dc3545',
  },
  mensajeLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#007bff',
    marginBottom: 4,
  },
  mensajeLabelContratado: {
    color: '#155724',
  },
  mensajeLabelEntrevista: {
    color: '#0c5460',
  },
  mensajeLabelRechazado: {
    color: '#721c24',
  },
  mensajeLabelPersonalizado: {
    color: '#004085',
  },
  mensajeText: {
    fontSize: 12,
    color: '#495057',
    lineHeight: 16,
  },
  entrevistaDate: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0c5460',
    marginTop: 4,
    fontStyle: 'italic',
  },
  mensajePersonalizadoContainer: {
    backgroundColor: '#e2f0fb',
    borderLeftColor: '#007bff',
  },
  actionsContainer: {
    flexDirection: 'row',
    gap: 8,
  },
  detallesButton: {
    flex: 1,
    backgroundColor: '#007bff',
    paddingVertical: 8,
    borderRadius: 6,
    alignItems: 'center',
  },
  contratoButton: {
    backgroundColor: '#28a745',
  },
  detallesButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  vacanteButton: {
    flex: 1,
    backgroundColor: '#6c757d',
    paddingVertical: 8,
    borderRadius: 6,
    alignItems: 'center',
  },
  contactarEmpresaButton: {
    backgroundColor: '#17a2b8',
  },
  vacanteButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
});

export default MisPostulacionesScreen;