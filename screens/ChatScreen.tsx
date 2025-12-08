import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Button,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Alert,
  Modal,
  Linking // Buat buka file PDF/Doc di browser/viewer HP
} from "react-native";
import AsyncStorage from '@react-native-async-storage/async-storage';
// Import Image Picker
import { launchImageLibrary } from 'react-native-image-picker';
// Import Document Picker (BARU)
import DocumentPicker, { DocumentPickerResponse } from 'react-native-document-picker';

import {
  addDoc,
  serverTimestamp,
  query,
  orderBy,
  onSnapshot,
  messagesCollection,
  auth,
  signOut,
  // NATIVE STORAGE
  storage
} from "../firebase";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../App";

type MessageType = {
  id: string;
  text: string;
  fileUrl?: string;   // Ganti imageUrl jadi fileUrl biar umum
  fileType?: string;  // 'image', 'pdf', 'doc', dll
  fileName?: string;  // Nama file asli
  user: string;
  createdAt: { seconds: number; nanoseconds: number } | null;
};

type Props = NativeStackScreenProps<RootStackParamList, "Chat">;

export default function ChatScreen({ route }: Props) {
  const userName = route.params.name;
  const [message, setMessage] = useState<string>("");
  const [messages, setMessages] = useState<MessageType[]>([]);

  // State untuk file yang mau dikirim (Bisa Gambar atau Dokumen)
  const [selectedFile, setSelectedFile] = useState<{uri: string, type: string, name: string} | null>(null);

  const [isUploading, setIsUploading] = useState(false);
  const [fullImage, setFullImage] = useState<string | null>(null);

  const STORAGE_KEY = 'chat_history_v1';

  useEffect(() => {
    const loadLocalChat = async () => {
      try {
        const jsonValue = await AsyncStorage.getItem(STORAGE_KEY);
        if (jsonValue != null) setMessages(JSON.parse(jsonValue));
      } catch (e) {}
    };
    loadLocalChat();

    const q = query(messagesCollection, orderBy("createdAt", "desc"));
    const unsub = onSnapshot(q, (snapshot) => {
      const list: MessageType[] = [];
      snapshot.forEach((doc) => {
        list.push({ id: doc.id, ...(doc.data() as Omit<MessageType, "id">) });
      });
      setMessages(list);
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    }, (error) => console.error(error));

    return () => unsub();
  }, []);


  // --- 1. PILIH GAMBAR (Image Picker) ---
  const pickImage = async () => {
    try {
      const result = await launchImageLibrary({
        mediaType: 'photo',
        quality: 0.5,
        includeBase64: false
      });

      if (result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setSelectedFile({
          uri: asset.uri!,
          type: 'image/jpeg', // Default image
          name: asset.fileName || `img_${Date.now()}.jpg`
        });
      }
    } catch (err) {
      console.log("Batal pilih gambar");
    }
  };

  // --- 2. PILIH DOKUMEN (Document Picker) ---
  const pickDocument = async () => {
    try {
      const result = await DocumentPicker.pickSingle({
        type: [DocumentPicker.types.allFiles], // Bisa PDF, Zip, Docx, dll
      });

      // Cek ukuran file (misal max 5MB)
      if (result.size && result.size > 5 * 1024 * 1024) {
        Alert.alert("Kegedean", "Maksimal ukuran file 5MB ya.");
        return;
      }

      setSelectedFile({
        uri: result.uri,
        type: result.type || 'application/octet-stream',
        name: result.name || `doc_${Date.now()}`
      });

    } catch (err) {
      if (DocumentPicker.isCancel(err)) {
        console.log("Batal pilih dokumen");
      } else {
        console.error("Error pilih dokumen:", err);
      }
    }
  };

  // --- 3. KIRIM PESAN (UPLOAD GENERIC) ---
  const sendMessage = async () => {
    if (!message.trim() && !selectedFile) return;

    setIsUploading(true);

    try {
      let downloadUrl = null;
      let fileType = null;
      let fileName = null;

      if (selectedFile) {
        const isImage = selectedFile.type.startsWith('image');
        // Pisahkan folder biar rapi
        const folder = isImage ? 'chat_images' : 'chat_docs';
        const storagePath = `${folder}/${Date.now()}_${selectedFile.name}`;

        // Upload pakai Native SDK
        const reference = storage().ref(storagePath);
        await reference.putFile(selectedFile.uri);

        downloadUrl = await reference.getDownloadURL();
        fileType = selectedFile.type;
        fileName = selectedFile.name;
      }

      await addDoc(messagesCollection, {
        text: message,
        fileUrl: downloadUrl, // URL File
        fileType: fileType,   // Jenis File (image/jpeg atau application/pdf)
        fileName: fileName,   // Nama File
        user: userName,
        createdAt: serverTimestamp(),
      });

      setMessage("");
      setSelectedFile(null);

    } catch (error: any) {
      console.error("Gagal kirim:", error);
      Alert.alert("Gagal Upload", error.message);
    } finally {
      setIsUploading(false);
    }
  };

  const handleLogout = async () => {
    try { await signOut(auth); AsyncStorage.removeItem(STORAGE_KEY); } catch(e){}
  };

  // Fungsi buka file dokumen
  const openFile = (url: string) => {
    Linking.openURL(url).catch(err => Alert.alert("Error", "Gak bisa buka file ini"));
  };

  const renderItem = ({ item }: { item: MessageType }) => {
    const isMyMsg = item.user === userName;
    // Cek apakah ini gambar atau dokumen
    const isImage = item.fileType?.startsWith('image') || (item.fileUrl && !item.fileType); // Support legacy data

    return (
      <View style={[styles.msgBox, isMyMsg ? styles.myMsg : styles.otherMsg]}>
        <Text style={styles.sender}>{item.user}</Text>

        {/* LOGIKA TAMPILAN */}
        {item.fileUrl && (
          isImage ? (
            // TAMPILAN GAMBAR
            <TouchableOpacity onPress={() => setFullImage(item.fileUrl!)}>
              <Image
                  source={{ uri: item.fileUrl }}
                  style={{ width: 200, height: 200, borderRadius: 8, marginBottom: 5, backgroundColor: '#ddd' }}
                  resizeMode="cover"
              />
            </TouchableOpacity>
          ) : (
            // TAMPILAN DOKUMEN (Kotak File)
            <TouchableOpacity
              style={styles.fileContainer}
              onPress={() => openFile(item.fileUrl!)}
            >
              <Text style={{fontSize: 24, marginRight: 10}}>📄</Text>
              <View style={{flex: 1}}>
                <Text style={styles.fileName} numberOfLines={1}>{item.fileName || 'Dokumen'}</Text>
                <Text style={styles.fileType}>Klik untuk buka</Text>
              </View>
            </TouchableOpacity>
          )
        )}

        {item.text ? <Text style={{ color: '#000' }}>{item.text}</Text> : null}
      </View>
    );
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <Text style={styles.headerText}>User: {userName}</Text>
        <TouchableOpacity onPress={handleLogout} style={styles.logoutButton}>
          <Text style={styles.logoutButtonText}>Logout</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={{ padding: 10 }}
        inverted
      />

      {/* Preview File Sebelum Kirim */}
      {selectedFile && (
        <View style={styles.previewContainer}>
          {selectedFile.type.startsWith('image') ? (
             <Image source={{ uri: selectedFile.uri }} style={styles.previewImage} />
          ) : (
             <View style={styles.previewFileIcon}>
               <Text style={{fontSize: 20}}>📄</Text>
               <Text style={{fontSize: 10, marginLeft:5}} numberOfLines={1}>{selectedFile.name}</Text>
             </View>
          )}

          <TouchableOpacity onPress={() => setSelectedFile(null)} style={styles.closeButton}>
            <Text style={{color: 'white', fontWeight:'bold'}}>X</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.inputRow}>
        {/* Tombol Gambar */}
        <TouchableOpacity onPress={pickImage} style={styles.iconButton} disabled={isUploading}>
            <Text style={{fontSize: 20}}>📷</Text>
        </TouchableOpacity>

        {/* Tombol Dokumen (Paperclip) */}
        <TouchableOpacity onPress={pickDocument} style={styles.iconButton} disabled={isUploading}>
            <Text style={{fontSize: 20}}>📎</Text>
        </TouchableOpacity>

        <TextInput
          style={styles.input}
          placeholder="Ketik pesan..."
          placeholderTextColor="#666"
          value={message}
          onChangeText={setMessage}
          editable={!isUploading}
        />

        {isUploading ? (
            <ActivityIndicator size="small" color="#0000ff" />
        ) : (
            <Button title="Kirim" onPress={sendMessage} disabled={isUploading} />
        )}
      </View>

      {/* Modal Gambar Full */}
      <Modal visible={fullImage !== null} transparent={true} onRequestClose={() => setFullImage(null)}>
        <View style={styles.modalBackground}>
            <TouchableOpacity style={styles.modalClose} onPress={() => setFullImage(null)}>
                <Text style={{color: 'white', fontSize: 20}}>Tutup</Text>
            </TouchableOpacity>
            {fullImage && (
                <Image source={{ uri: fullImage }} style={styles.modalImage} resizeMode="contain" />
            )}
        </View>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  msgBox: { padding: 10, marginVertical: 6, borderRadius: 6, maxWidth: "80%" },
  myMsg: { backgroundColor: "#d1f0ff", alignSelf: "flex-end" },
  otherMsg: { backgroundColor: "#eee", alignSelf: "flex-start" },
  sender: { fontWeight: "bold", marginBottom: 2, fontSize: 12, color: '#444' },
  inputRow: { flexDirection: "row", padding: 10, borderTopWidth: 1, borderColor: "#ccc", alignItems: 'center', backgroundColor: '#fff' },
  input: { flex: 1, borderWidth: 1, marginRight: 10, padding: 8, borderRadius: 6, color: '#000', backgroundColor: '#fff' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 10, borderBottomWidth: 1, borderColor: '#ccc', backgroundColor: '#f0f0f0' },
  headerText: { fontSize: 16, fontWeight: 'bold', color: '#000' },
  logoutButton: { padding: 8, backgroundColor: '#ff4d4d', borderRadius: 5 },
  logoutButtonText: { color: '#fff', fontWeight: 'bold' },

  iconButton: { marginRight: 5, padding: 10, backgroundColor: '#eee', borderRadius: 20 },

  previewContainer: { padding: 10, borderTopWidth: 1, borderColor: '#ccc', flexDirection: 'row', alignItems: 'center', backgroundColor: '#f9f9f9' },
  previewImage: { width: 50, height: 50, borderRadius: 5 },
  previewFileIcon: { flexDirection: 'row', alignItems:'center', padding: 5, backgroundColor: '#ddd', borderRadius: 5 },

  closeButton: { position: 'absolute', top: 5, left: 60, backgroundColor: 'red', borderRadius: 15, width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  modalBackground: { flex: 1, backgroundColor: 'black', justifyContent: 'center', alignItems: 'center' },
  modalImage: { width: '100%', height: '80%' },
  modalClose: { position: 'absolute', top: 40, right: 20, zIndex: 1, padding: 10 },

  // Style untuk Dokumen di Chat
  fileContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.05)',
    padding: 10,
    borderRadius: 8,
    marginBottom: 5,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.1)'
  },
  fileName: { fontWeight: 'bold', color: '#333', fontSize: 14 },
  fileType: { fontSize: 10, color: '#666' }
});