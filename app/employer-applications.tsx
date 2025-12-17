import DateTimePicker from '@react-native-community/datetimepicker';
import { useRouter } from 'expo-router';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where
} from 'firebase/firestore';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  View,
} from 'react-native';
import { Colors } from '../constants/Colors';
import { useAuth } from '../src/contexts/AuthContext';
import { db } from '../src/firebase/firebase';

const EmployerApplications = () => {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];
  const { user, logout } = useAuth();
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [aplicaciones, setAplicaciones] = useState<any[]>([]);
  const [selectedAplicacion, setSelectedAplicacion] = useState<any>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [entrevistaDate, setEntrevistaDate] = useState(new Date());
  const [entrevistaTime, setEntrevistaTime] = useState('10:00');
  const [entrevistaModal, setEntrevistaModal] = useState(false);
  const [entrevistaMode, setEntrevistaMode] = useState<'date' | 'time'>('date');
  const [mensajePersonalizado, setMensajePersonalizado] = useState('');
  const [mensajeModal, setMensajeModal] = useState(false);
  
  // 🔥 NUEVO: Estado para filtros
  const [filtroEstado, setFiltroEstado] = useState<
    'todos' | 'pendiente' | 'revisado' | 'entrevista' | 'contratado' | 'rechazado'
  >('todos');

  useEffect(() => {
    if (user) {
      loadAplicaciones();
    }
  }, [user]);

  const loadAplicaciones = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const q = query(
        collection(db, 'postulaciones'),
        where('empresaId', '==', user.uid),
        where('activa', '==', true)
      );
      const querySnapshot = await getDocs(q);
      
      const aplicacionesData = await Promise.all(
        querySnapshot.docs.map(async (docSnapshot) => {
          const data = docSnapshot.data();
          
          let estudianteInfo = {};
          if (data.estudianteId) {
            try {
              const estudianteDoc = await getDoc(doc(db, 'users', data.estudianteId));
              if (estudianteDoc.exists()) {
                estudianteInfo = estudianteDoc.data();
              }
            } catch (error) {
              console.error('Error cargando estudiante:', error);
            }
          }

          let vacanteInfo = {};
          if (data.vacanteId) {
            try {
              const vacanteDoc = await getDoc(doc(db, 'vacantes', data.vacanteId));
              if (vacanteDoc.exists()) {
                vacanteInfo = vacanteDoc.data();
              }
            } catch (error) {
              console.error('Error cargando vacante:', error);
            }
          }

          return {
            id: docSnapshot.id,
            ...data,
            estudiante: estudianteInfo,
            vacante: vacanteInfo,
          };
        })
      );

      // Ordenar por fecha más reciente
      aplicacionesData.sort((a, b) => {
        const fechaA = a.fechaPostulacion?.toDate?.() || new Date(0);
        const fechaB = b.fechaPostulacion?.toDate?.() || new Date(0);
        return fechaB.getTime() - fechaA.getTime();
      });

      setAplicaciones(aplicacionesData);
    } catch (error) {
      console.error('Error cargando aplicaciones:', error);
      Alert.alert('Error', 'No se pudieron cargar las aplicaciones');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // 🔥 NUEVO: Filtrar aplicaciones según estado seleccionado
  const aplicacionesFiltradas = filtroEstado === 'todos' 
    ? aplicaciones 
    : aplicaciones.filter(a => a.estado === filtroEstado);

  const onRefresh = () => {
    setRefreshing(true);
    loadAplicaciones();
  };

  const handleViewDetails = (aplicacion: any) => {
    setSelectedAplicacion(aplicacion);
    setModalVisible(true);
  };

  // 🔥 MEJORA 1: Función para marcar como revisado
  const handleMarcarComoRevisado = async (aplicacionId: string) => {
    setLoading(true);
    try {
      await updateDoc(doc(db, 'postulaciones', aplicacionId), {
        estado: 'revisado',
        mensajeEmpresa: 'Tu aplicación ha sido revisada por nuestra empresa.',
        fechaActualizacion: serverTimestamp(),
      });
      Alert.alert('Éxito', 'Aplicación marcada como revisada');
      loadAplicaciones();
      setModalVisible(false);
    } catch (error: any) {
      console.error('Error marcando como revisado:', error);
      Alert.alert('Error', 'No se pudo actualizar la aplicación');
    } finally {
      setLoading(false);
    }
  };

  // 🔥 MEJORA 2: Función para rechazar con mensaje personalizado
  const handleRechazarConMensaje = () => {
    if (!mensajePersonalizado.trim()) {
      Alert.alert('Error', 'Por favor escribe un mensaje para el estudiante');
      return;
    }

    Alert.alert(
      'Rechazar aplicación',
      '¿Estás seguro de que deseas rechazar esta aplicación?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Rechazar',
          style: 'destructive',
          onPress: async () => {
            setLoading(true);
            try {
              await updateDoc(doc(db, 'postulaciones', selectedAplicacion.id), {
                estado: 'rechazado',
                mensajeEmpresa: mensajePersonalizado,
                fechaActualizacion: serverTimestamp(),
              });
              Alert.alert('Éxito', 'Aplicación rechazada con mensaje');
              loadAplicaciones();
              setMensajeModal(false);
              setModalVisible(false);
              setMensajePersonalizado('');
            } catch (error: any) {
              console.error('Error rechazando aplicación:', error);
              Alert.alert('Error', 'No se pudo rechazar la aplicación');
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleDeleteAplicacion = (aplicacionId: string) => {
    Alert.alert(
      'Confirmar eliminación',
      '¿Estás seguro de que deseas eliminar esta aplicación?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            setLoading(true);
            try {
              await updateDoc(doc(db, 'postulaciones', aplicacionId), {
                activa: false,
                estado: 'rechazado',
                mensajeEmpresa: 'Tu aplicación ha sido eliminada por la empresa.',
                fechaActualizacion: serverTimestamp(),
              });
              Alert.alert('Éxito', 'Aplicación eliminada correctamente');
              loadAplicaciones();
              setModalVisible(false);
            } catch (error: any) {
              console.error('Error eliminando aplicación:', error);
              Alert.alert('Error', 'No se pudo eliminar la aplicación');
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleAceptarAplicacion = async (aplicacionId: string) => {
    Alert.alert(
      'Aceptar aplicación',
      '¿Estás seguro de que deseas aceptar esta aplicación?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Aceptar',
          onPress: async () => {
            setLoading(true);
            try {
              await updateDoc(doc(db, 'postulaciones', aplicacionId), {
                estado: 'contratado',
                mensajeEmpresa: '¡Felicitaciones! Has sido contratado para este puesto.',
                fechaActualizacion: serverTimestamp(),
              });
              Alert.alert('Éxito', 'Aplicación aceptada correctamente');
              loadAplicaciones();
              setModalVisible(false);
            } catch (error: any) {
              console.error('Error aceptando aplicación:', error);
              Alert.alert('Error', 'No se pudo aceptar la aplicación');
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleProgramarEntrevista = (aplicacionId: string) => {
    setEntrevistaModal(true);
  };

  const handleConfirmarEntrevista = async (aplicacionId: string) => {
    if (!entrevistaDate || !entrevistaTime) {
      Alert.alert('Error', 'Por favor selecciona fecha y hora de la entrevista');
      return;
    }

    // Combina fecha y hora
    const fechaEntrevista = new Date(entrevistaDate);
    const [hours, minutes] = entrevistaTime.split(':').map(Number);
    fechaEntrevista.setHours(hours, minutes);

    // Formatear fecha para el mensaje
    const fechaFormateada = fechaEntrevista.toLocaleDateString('es-ES', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    setLoading(true);
    try {
      await updateDoc(doc(db, 'postulaciones', aplicacionId), {
        estado: 'entrevista',
        fechaEntrevista: fechaEntrevista,
        mensajeEmpresa: `¡Te hemos invitado a una entrevista! La entrevista está programada para el ${fechaFormateada}. Por favor confirma tu asistencia.`,
        fechaActualizacion: serverTimestamp(),
      });
      
      Alert.alert('Éxito', 'Entrevista programada correctamente');
      loadAplicaciones();
      setEntrevistaModal(false);
      setModalVisible(false);
    } catch (error: any) {
      console.error('Error programando entrevista:', error);
      Alert.alert('Error', 'No se pudo programar la entrevista');
    } finally {
      setLoading(false);
    }
  };

  const onChangeDate = (event: any, selectedDate?: Date) => {
    setShowDatePicker(false);
    if (selectedDate) {
      setEntrevistaDate(selectedDate);
    }
  };

  const showMode = (currentMode: 'date' | 'time') => {
    setEntrevistaMode(currentMode);
    setShowDatePicker(true);
  };

  const getEstadoColor = (estado: string) => {
    switch (estado) {
      case 'pendiente':
        return '#FFA500'; // Naranja
      case 'revisado':
        return '#4169E1'; // Azul real
      case 'entrevista':
        return '#9370DB'; // Púrpura medio
      case 'rechazado':
        return '#DC143C'; // Rojo carmesí
      case 'contratado':
        return '#32CD32'; // Verde lima
      default:
        return '#6c757d'; // Gris
    }
  };

  const getEstadoText = (estado: string) => {
    switch (estado) {
      case 'pendiente':
        return 'Pendiente';
      case 'revisado':
        return 'Revisado';
      case 'entrevista':
        return 'Entrevista Programada';
      case 'rechazado':
        return 'Rechazado';
      case 'contratado':
        return 'Contratado';
      default:
        return estado;
    }
  };

  // 🔥 NUEVO: Función para obtener color de fondo del filtro (fijos)
  const getFilterBackgroundColor = (filtroKey: string, isActive: boolean) => {
    if (!isActive) return '#f8f9fa'; // Gris claro para inactivos
    
    switch (filtroKey) {
      case 'todos':
        return '#6c757d'; // Gris para "Todos"
      case 'pendiente':
        return '#FFA500'; // Naranja
      case 'revisado':
        return '#4169E1'; // Azul real
      case 'entrevista':
        return '#9370DB'; // Púrpura medio
      case 'rechazado':
        return '#DC143C'; // Rojo carmesí
      case 'contratado':
        return '#32CD32'; // Verde lima
      default:
        return '#6c757d'; // Gris
    }
  };

  // 🔥 NUEVO: Función para obtener color del texto del filtro
  const getFilterTextColor = (filtroKey: string, isActive: boolean) => {
    return isActive ? '#FFFFFF' : '#495057'; // Blanco para activos, gris oscuro para inactivos
  };

  // 🔥 NUEVO: Función para obtener color del borde del filtro
  const getFilterBorderColor = (filtroKey: string, isActive: boolean) => {
    if (!isActive) return '#dee2e6'; // Gris claro para inactivos
    
    switch (filtroKey) {
      case 'todos':
        return '#6c757d'; // Gris
      case 'pendiente':
        return '#FFA500'; // Naranja
      case 'revisado':
        return '#4169E1'; // Azul real
      case 'entrevista':
        return '#9370DB'; // Púrpura medio
      case 'rechazado':
        return '#DC143C'; // Rojo carmesí
      case 'contratado':
        return '#32CD32'; // Verde lima
      default:
        return '#6c757d'; // Gris
    }
  };

  const formatDate = (timestamp: any) => {
    if (!timestamp) return 'Fecha no disponible';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return date.toLocaleDateString('es-ES', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  const formatDateTime = (timestamp: any) => {
    if (!timestamp) return 'Fecha no disponible';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return date.toLocaleDateString('es-ES', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getStatusBadge = (estado: string) => {
    const color = getEstadoColor(estado);
    const text = getEstadoText(estado);
    
    let icon = '🕐';
    if (estado === 'revisado') icon = '👁️';
    if (estado === 'entrevista') icon = '📅';
    if (estado === 'contratado') icon = '✅';
    if (estado === 'rechazado') icon = '❌';

    return { color, text, icon };
  };

  const handleLogout = () => {
    Alert.alert(
      'Cerrar sesión',
      '¿Estás seguro de que deseas cerrar sesión?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Cerrar sesión',
          style: 'destructive',
          onPress: async () => {
            try {
              await logout();
              router.replace('/login');
            } catch (error) {
              Alert.alert('Error', 'No se pudo cerrar sesión');
            }
          },
        },
      ]
    );
  };

  // 🔥 NUEVO: Contar aplicaciones por estado para estadísticas
  const stats = {
    total: aplicaciones.length,
    pendientes: aplicaciones.filter(a => a.estado === 'pendiente').length,
    revisados: aplicaciones.filter(a => a.estado === 'revisado').length,
    entrevistas: aplicaciones.filter(a => a.estado === 'entrevista').length,
    contratados: aplicaciones.filter(a => a.estado === 'contratado').length,
    rechazados: aplicaciones.filter(a => a.estado === 'rechazado').length,
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: theme.text }]}>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Aplicaciones Recibidas</Text>
        <View style={styles.headerButtons}>
          <TouchableOpacity
            style={[styles.headerButton, { backgroundColor: theme.buttonBackground }]}
            onPress={() => router.push('/employer-dashboard')}
          >
            <Text style={[styles.headerButtonText, { color: theme.buttonText }]}>
              Dashboard
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.headerButton, { backgroundColor: theme.buttonBackground }]}
            onPress={handleLogout}
          >
            <Text style={[styles.headerButtonText, { color: theme.buttonText }]}>
              Cerrar Sesión
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Estadísticas rápidas - AHORA SON CLICKEABLES */}
      <View style={[styles.statsContainer, { backgroundColor: theme.card }]}>
        <TouchableOpacity 
          style={[styles.statItem, filtroEstado === 'todos' && styles.statItemActive]}
          onPress={() => setFiltroEstado('todos')}
        >
          <Text style={[styles.statNumber, { color: theme.text }]}>
            {stats.total}
          </Text>
          <Text style={[styles.statLabel, { color: theme.text }]}>Total</Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.statItem, filtroEstado === 'pendiente' && styles.statItemActive]}
          onPress={() => setFiltroEstado('pendiente')}
        >
          <Text style={[styles.statNumber, styles.statPending]}>
            {stats.pendientes}
          </Text>
          <Text style={[styles.statLabel, { color: theme.text }]}>Pendientes</Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.statItem, filtroEstado === 'entrevista' && styles.statItemActive]}
          onPress={() => setFiltroEstado('entrevista')}
        >
          <Text style={[styles.statNumber, styles.statInterview]}>
            {stats.entrevistas}
          </Text>
          <Text style={[styles.statLabel, { color: theme.text }]}>Entrevistas</Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.statItem, filtroEstado === 'contratado' && styles.statItemActive]}
          onPress={() => setFiltroEstado('contratado')}
        >
          <Text style={[styles.statNumber, styles.statContratado]}>
            {stats.contratados}
          </Text>
          <Text style={[styles.statLabel, { color: theme.text }]}>Contratados</Text>
        </TouchableOpacity>
      </View>

      {/* 🔥 NUEVO: Filtros de estado - Scroll horizontal */}
      <ScrollView 
        horizontal 
        style={styles.filtersScroll}
        showsHorizontalScrollIndicator={false}
      >
        <View style={styles.filtersContainer}>
          {[
            { key: 'todos' as const, label: 'Todos', icon: '📋' },
            { key: 'pendiente' as const, label: 'Pendientes', icon: '🕐' },
            { key: 'revisado' as const, label: 'Revisados', icon: '👁️' },
            { key: 'entrevista' as const, label: 'Entrevistas', icon: '📅' },
            { key: 'contratado' as const, label: 'Contratados', icon: '✅' },
            { key: 'rechazado' as const, label: 'Rechazados', icon: '❌' },
          ].map((filtro) => {
            const isActive = filtroEstado === filtro.key;
            const backgroundColor = getFilterBackgroundColor(filtro.key, isActive);
            const textColor = getFilterTextColor(filtro.key, isActive);
            const borderColor = getFilterBorderColor(filtro.key, isActive);
            
            return (
              <TouchableOpacity
                key={filtro.key}
                style={[
                  styles.filterButton,
                  { 
                    backgroundColor,
                    borderColor,
                    borderWidth: 1,
                  },
                  isActive && styles.filterButtonActive,
                ]}
                onPress={() => setFiltroEstado(filtro.key)}
              >
                <Text style={[
                  styles.filterIcon,
                  isActive && styles.filterIconActive,
                  { color: textColor }
                ]}>
                  {filtro.icon}
                </Text>
                <Text style={[
                  styles.filterText,
                  { color: textColor },
                  isActive && styles.filterTextActive
                ]}>
                  {filtro.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      {/* Indicador del filtro activo */}
      <View style={[styles.filtroActivoContainer, { backgroundColor: theme.card }]}>
        <Text style={[styles.filtroActivoText, { color: theme.text }]}>
          {filtroEstado === 'todos' 
            ? 'Mostrando todas las aplicaciones' 
            : `Filtrado por: ${getEstadoText(filtroEstado)} (${aplicacionesFiltradas.length})`
          }
        </Text>
      </View>

      {/* Lista de aplicaciones FILTRADAS */}
      {loading && !refreshing ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.text} />
        </View>
      ) : (
        <ScrollView
          style={styles.aplicacionesList}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
        >
          {aplicacionesFiltradas.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={[styles.emptyIcon, { color: theme.text }]}>
                {filtroEstado === 'contratado' ? '✅' : 
                 filtroEstado === 'entrevista' ? '📅' : 
                 filtroEstado === 'rechazado' ? '❌' : '📋'}
              </Text>
              <Text style={[styles.emptyTitle, { color: theme.text }]}>
                {filtroEstado === 'todos' 
                  ? 'No hay aplicaciones recibidas aún'
                  : `No hay aplicaciones ${filtroEstado}s`
                }
              </Text>
              <Text style={[styles.emptyText, { color: theme.text }]}>
                {filtroEstado === 'todos' 
                  ? 'Cuando los estudiantes se postulen, aparecerán aquí.'
                  : `No tienes aplicaciones con estado "${getEstadoText(filtroEstado)}"`
                }
              </Text>
              {filtroEstado !== 'todos' && (
                <TouchableOpacity
                  style={[styles.verTodosButton, { backgroundColor: theme.buttonBackground }]}
                  onPress={() => setFiltroEstado('todos')}
                >
                  <Text style={[styles.verTodosButtonText, { color: theme.buttonText }]}>
                    Ver todas las aplicaciones
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            aplicacionesFiltradas.map((aplicacion) => {
              const status = getStatusBadge(aplicacion.estado || 'pendiente');
              
              return (
                <TouchableOpacity
                  key={aplicacion.id}
                  style={[styles.aplicacionCard, { 
                    backgroundColor: theme.card, 
                    borderColor: theme.border 
                  }]}
                  onPress={() => handleViewDetails(aplicacion)}
                >
                  <View style={styles.aplicacionHeader}>
                    <View style={styles.aplicacionInfo}>
                      <Text style={[styles.estudianteName, { color: theme.text }]}>
                        {aplicacion.estudiante?.displayName || aplicacion.estudiante?.email || 'Estudiante'}
                      </Text>
                      <Text style={[styles.estudianteEmail, { color: theme.text }]}>
                        {aplicacion.estudiante?.email || 'Email no disponible'}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.estadoBadge,
                        { backgroundColor: status.color },
                      ]}
                    >
                      <Text style={styles.estadoText}>
                        {status.icon} {status.text}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.aplicacionDetails}>
                    <Text style={[styles.detailLabel, { color: theme.text }]}>Vacante:</Text>
                    <Text style={[styles.detailValue, { color: theme.text }]}>
                      {aplicacion.vacante?.titulo || 'Vacante no disponible'}
                    </Text>
                  </View>

                  {aplicacion.estado === 'entrevista' && aplicacion.fechaEntrevista && (
                    <View style={styles.aplicacionDetails}>
                      <Text style={[styles.detailLabel, { color: theme.text }]}>Entrevista:</Text>
                      <Text style={[styles.detailValue, { color: theme.text }]}>
                        {formatDateTime(aplicacion.fechaEntrevista)}
                      </Text>
                    </View>
                  )}

                  <View style={styles.aplicacionDetails}>
                    <Text style={[styles.detailLabel, { color: theme.text }]}>Postulación:</Text>
                    <Text style={[styles.detailValue, { color: theme.text }]}>
                      {formatDate(aplicacion.fechaPostulacion)}
                    </Text>
                  </View>

                  <Text style={[styles.verDetallesText, { color: theme.primary }]}>
                    👆 Toca para ver detalles y gestionar
                  </Text>
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>
      )}

      {/* Modal de Detalles */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalContainer}>
          <View style={[styles.modalContent, { backgroundColor: theme.background }]}>
            <ScrollView>
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: theme.text }]}>
                  Detalles de la Aplicación
                </Text>
                <TouchableOpacity onPress={() => setModalVisible(false)}>
                  <Text style={[styles.closeButton, { color: theme.text }]}>✕</Text>
                </TouchableOpacity>
              </View>

              {selectedAplicacion && (
                <>
                  {/* Información del Estudiante */}
                  <View style={styles.section}>
                    <Text style={[styles.sectionTitle, { color: theme.text }]}>
                      Información del Estudiante
                    </Text>
                    <View style={styles.detailRow}>
                      <Text style={[styles.detailLabelModal, { color: theme.text }]}>Nombre:</Text>
                      <Text style={[styles.detailValueModal, { color: theme.text }]}>
                        {selectedAplicacion.estudiante?.displayName || 'No especificado'}
                      </Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={[styles.detailLabelModal, { color: theme.text }]}>Email:</Text>
                      <Text style={[styles.detailValueModal, { color: theme.text }]}>
                        {selectedAplicacion.estudiante?.email || 'No especificado'}
                      </Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={[styles.detailLabelModal, { color: theme.text }]}>Teléfono:</Text>
                      <Text style={[styles.detailValueModal, { color: theme.text }]}>
                        {selectedAplicacion.estudiante?.telefono || 'No especificado'}
                      </Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={[styles.detailLabelModal, { color: theme.text }]}>Carrera:</Text>
                      <Text style={[styles.detailValueModal, { color: theme.text }]}>
                        {selectedAplicacion.estudiante?.carrera || 'No especificada'}
                      </Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={[styles.detailLabelModal, { color: theme.text }]}>Universidad:</Text>
                      <Text style={[styles.detailValueModal, { color: theme.text }]}>
                        {selectedAplicacion.estudiante?.universidad || 'No especificada'}
                      </Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={[styles.detailLabelModal, { color: theme.text }]}>Semestre:</Text>
                      <Text style={[styles.detailValueModal, { color: theme.text }]}>
                        {selectedAplicacion.estudiante?.semestre || 'No especificado'}
                      </Text>
                    </View>
                  </View>

                  {/* Información de la Vacante */}
                  <View style={styles.section}>
                    <Text style={[styles.sectionTitle, { color: theme.text }]}>
                      Información de la Vacante
                    </Text>
                    <View style={styles.detailRow}>
                      <Text style={[styles.detailLabelModal, { color: theme.text }]}>Puesto:</Text>
                      <Text style={[styles.detailValueModal, { color: theme.text }]}>
                        {selectedAplicacion.vacante?.titulo || 'No especificado'}
                      </Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={[styles.detailLabelModal, { color: theme.text }]}>Tipo:</Text>
                      <Text style={[styles.detailValueModal, { color: theme.text }]}>
                        {selectedAplicacion.vacante?.tipo || 'No especificado'}
                      </Text>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={[styles.detailLabelModal, { color: theme.text }]}>Ubicación:</Text>
                      <Text style={[styles.detailValueModal, { color: theme.text }]}>
                        {selectedAplicacion.vacante?.ubicacion || 'No especificado'}
                      </Text>
                    </View>
                  </View>

                  {/* Estado de la Aplicación */}
                  <View style={styles.section}>
                    <Text style={[styles.sectionTitle, { color: theme.text }]}>
                      Estado de la Aplicación
                    </Text>
                    <View style={styles.detailRow}>
                      <Text style={[styles.detailLabelModal, { color: theme.text }]}>Estado actual:</Text>
                      <View
                        style={[
                          styles.estadoBadgeModal,
                          { backgroundColor: getEstadoColor(selectedAplicacion.estado || 'pendiente') },
                        ]}
                      >
                        <Text style={styles.estadoTextModal}>
                          {getEstadoText(selectedAplicacion.estado || 'pendiente')}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.detailRow}>
                      <Text style={[styles.detailLabelModal, { color: theme.text }]}>Postulación:</Text>
                      <Text style={[styles.detailValueModal, { color: theme.text }]}>
                        {formatDate(selectedAplicacion.fechaPostulacion)}
                      </Text>
                    </View>
                    {selectedAplicacion.fechaEntrevista && (
                      <View style={styles.detailRow}>
                        <Text style={[styles.detailLabelModal, { color: theme.text }]}>Entrevista:</Text>
                        <Text style={[styles.detailValueModal, { color: theme.text }]}>
                          {formatDateTime(selectedAplicacion.fechaEntrevista)}
                        </Text>
                      </View>
                    )}
                  </View>

                  {/* Botones de Acción */}
                  <View style={styles.actionsContainer}>
                    {selectedAplicacion.estado === 'pendiente' && (
                      <TouchableOpacity
                        style={[styles.actionButton, styles.revisarButton]}
                        onPress={() => handleMarcarComoRevisado(selectedAplicacion.id)}
                      >
                        <Text style={styles.actionButtonText}>👁️ Marcar como Revisado</Text>
                      </TouchableOpacity>
                    )}

                    {selectedAplicacion.estado !== 'contratado' && selectedAplicacion.estado !== 'rechazado' && (
                      <>
                        {selectedAplicacion.estado !== 'entrevista' && (
                          <TouchableOpacity
                            style={[styles.actionButton, styles.entrevistaButton]}
                            onPress={() => handleProgramarEntrevista(selectedAplicacion.id)}
                          >
                            <Text style={styles.actionButtonText}>📅 Programar Entrevista</Text>
                          </TouchableOpacity>
                        )}
                        
                        <TouchableOpacity
                          style={[styles.actionButton, styles.aceptarButton]}
                          onPress={() => handleAceptarAplicacion(selectedAplicacion.id)}
                        >
                          <Text style={styles.actionButtonText}>✅ Aceptar y Contratar</Text>
                        </TouchableOpacity>
                      </>
                    )}
                    
                    <TouchableOpacity
                      style={[styles.actionButton, styles.rechazarButton]}
                      onPress={() => setMensajeModal(true)}
                    >
                      <Text style={styles.actionButtonText}>❌ Rechazar con Mensaje</Text>
                    </TouchableOpacity>
                    
                    <TouchableOpacity
                      style={[styles.actionButton, styles.eliminarButton]}
                      onPress={() => handleDeleteAplicacion(selectedAplicacion.id)}
                    >
                      <Text style={styles.actionButtonText}>🗑️ Eliminar Aplicación</Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Modal para Programar Entrevista */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={entrevistaModal}
        onRequestClose={() => setEntrevistaModal(false)}
      >
        <View style={styles.modalContainer}>
          <View style={[styles.modalContent, { backgroundColor: theme.background }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>
                Programar Entrevista
              </Text>
              <TouchableOpacity onPress={() => setEntrevistaModal(false)}>
                <Text style={[styles.closeButton, { color: theme.text }]}>✕</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.entrevistaForm}>
              <Text style={[styles.label, { color: theme.text }]}>Fecha de la entrevista:</Text>
              <TouchableOpacity
                style={[styles.dateInput, { borderColor: theme.text }]}
                onPress={() => showMode('date')}
              >
                <Text style={[styles.dateInputText, { color: theme.text }]}>
                  {entrevistaDate.toLocaleDateString('es-ES', {
                    weekday: 'long',
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric'
                  })}
                </Text>
              </TouchableOpacity>

              <Text style={[styles.label, { color: theme.text }]}>Hora de la entrevista:</Text>
              <View style={styles.timeInputContainer}>
                <TextInput
                  style={[styles.timeInput, { borderColor: theme.text, color: theme.text }]}
                  value={entrevistaTime}
                  onChangeText={setEntrevistaTime}
                  placeholder="HH:MM (ej. 14:30)"
                  placeholderTextColor={theme.text}
                  keyboardType="numbers-and-punctuation"
                />
                <TouchableOpacity
                  style={[styles.timeButton, { backgroundColor: theme.buttonBackground }]}
                  onPress={() => showMode('time')}
                >
                  <Text style={[styles.timeButtonText, { color: theme.buttonText }]}>
                    Seleccionar Hora
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.entrevistaActions}>
                <TouchableOpacity
                  style={[styles.cancelButton, { borderColor: theme.text }]}
                  onPress={() => setEntrevistaModal(false)}
                >
                  <Text style={[styles.cancelButtonText, { color: theme.text }]}>
                    Cancelar
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.confirmButton, { backgroundColor: '#9370DB' }]}
                  onPress={() => handleConfirmarEntrevista(selectedAplicacion.id)}
                >
                  <Text style={styles.confirmButtonText}>
                    📅 Programar Entrevista
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal para Rechazar con Mensaje */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={mensajeModal}
        onRequestClose={() => setMensajeModal(false)}
      >
        <View style={styles.modalContainer}>
          <View style={[styles.modalContent, { backgroundColor: theme.background }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>
                Rechazar Aplicación
              </Text>
              <TouchableOpacity onPress={() => setMensajeModal(false)}>
                <Text style={[styles.closeButton, { color: theme.text }]}>✕</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.mensajeForm}>
              <Text style={[styles.label, { color: theme.text }]}>
                Escribe un mensaje personalizado para el estudiante:
              </Text>
              <TextInput
                style={[styles.mensajeInput, { 
                  borderColor: theme.text, 
                  color: theme.text,
                  backgroundColor: theme.card 
                }]}
                value={mensajePersonalizado}
                onChangeText={setMensajePersonalizado}
                placeholder="Ej: Gracias por tu interés, pero hemos decidido seguir con otros candidatos..."
                placeholderTextColor={theme.text}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
              />

              <View style={styles.mensajeActions}>
                <TouchableOpacity
                  style={[styles.cancelButton, { borderColor: theme.text }]}
                  onPress={() => {
                    setMensajeModal(false);
                    setMensajePersonalizado('');
                  }}
                >
                  <Text style={[styles.cancelButtonText, { color: theme.text }]}>
                    Cancelar
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.confirmButton, { backgroundColor: '#DC143C' }]}
                  onPress={handleRechazarConMensaje}
                >
                  <Text style={styles.confirmButtonText}>
                    Enviar y Rechazar
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* Date/Time Picker */}
      {showDatePicker && (
        <DateTimePicker
          value={entrevistaDate}
          mode={entrevistaMode}
          is24Hour={true}
          display="default"
          onChange={onChangeDate}
          minimumDate={new Date()}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    padding: 16,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  headerButtons: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  headerButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  headerButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  statsContainer: {
    flexDirection: 'row',
    padding: 16,
    borderBottomWidth: 1,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 8,
  },
  statItemActive: {
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
  },
  statNumber: {
    fontSize: 24,
    fontWeight: 'bold',
  },
  statPending: {
    color: '#FFA500',
  },
  statInterview: {
    color: '#9370DB',
  },
  statContratado: {
    color: '#32CD32',
  },
  statLabel: {
    fontSize: 12,
    marginTop: 4,
  },
  // 🔥 NUEVO: Estilos para filtros - AHORA CON COLORES FIJOS
  filtersScroll: {
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e9ecef',
  },
  filtersContainer: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 8,
    borderWidth: 1,
    minWidth: 100,
    justifyContent: 'center',
  },
  filterButtonActive: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  filterIcon: {
    fontSize: 16,
    marginRight: 6,
  },
  filterIconActive: {
    // El color se define dinámicamente ahora
  },
  filterText: {
    fontSize: 14,
    fontWeight: '600',
  },
  filterTextActive: {
    fontWeight: 'bold',
  },
  filtroActivoContainer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e9ecef',
  },
  filtroActivoText: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  aplicacionesList: {
    flex: 1,
    padding: 16,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: 16,
    opacity: 0.5,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
    textAlign: 'center',
  },
  emptyText: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
    opacity: 0.7,
  },
  verTodosButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  verTodosButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  aplicacionCard: {
    padding: 16,
    marginBottom: 16,
    borderRadius: 12,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  aplicacionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  aplicacionInfo: {
    flex: 1,
    marginRight: 8,
  },
  estudianteName: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  estudianteEmail: {
    fontSize: 14,
    opacity: 0.7,
  },
  estadoBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    minWidth: 120,
    alignItems: 'center',
  },
  estadoText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  aplicacionDetails: {
    flexDirection: 'row',
    marginBottom: 8,
    alignItems: 'center',
  },
  detailLabel: {
    fontSize: 14,
    fontWeight: '600',
    marginRight: 8,
    minWidth: 100,
  },
  detailValue: {
    fontSize: 14,
    flex: 1,
  },
  verDetallesText: {
    fontSize: 12,
    marginTop: 8,
    textAlign: 'right',
    fontStyle: 'italic',
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  modalContent: {
    width: '90%',
    maxHeight: '85%',
    borderRadius: 16,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    flex: 1,
  },
  closeButton: {
    fontSize: 24,
    paddingHorizontal: 10,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
    borderBottomWidth: 1,
    paddingBottom: 8,
  },
  detailRow: {
    flexDirection: 'row',
    marginBottom: 10,
    alignItems: 'center',
  },
  detailLabelModal: {
    fontSize: 14,
    fontWeight: '600',
    width: 120,
  },
  detailValueModal: {
    fontSize: 14,
    flex: 1,
  },
  estadoBadgeModal: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  estadoTextModal: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  actionsContainer: {
    marginTop: 24,
    gap: 12,
  },
  actionButton: {
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  revisarButton: {
    backgroundColor: '#4169E1',
  },
  entrevistaButton: {
    backgroundColor: '#9370DB',
  },
  aceptarButton: {
    backgroundColor: '#32CD32',
  },
  rechazarButton: {
    backgroundColor: '#FF6B6B',
  },
  eliminarButton: {
    backgroundColor: '#DC143C',
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  entrevistaForm: {
    marginTop: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  dateInput: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  dateInputText: {
    fontSize: 16,
  },
  timeInputContainer: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 24,
  },
  timeInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
  },
  timeButton: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    justifyContent: 'center',
  },
  timeButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  entrevistaActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  mensajeForm: {
    marginTop: 20,
  },
  mensajeInput: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    minHeight: 100,
    marginBottom: 24,
    textAlignVertical: 'top',
  },
  mensajeActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  cancelButton: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    padding: 16,
    alignItems: 'center',
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  confirmButton: {
    flex: 1,
    borderRadius: 8,
    padding: 16,
    alignItems: 'center',
  },
  confirmButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default EmployerApplications;