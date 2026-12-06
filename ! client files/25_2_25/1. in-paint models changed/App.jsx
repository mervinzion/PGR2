import React, { useState } from 'react';
import ImageUploader from './components/ImageUploader';
import Editor from './components/Editor';
import PowerPaintEditor from './components/PowerPaintEditor';
import OutpaintEditor from './components/OutpaintEditor';
import EnhanceEditor from './components/Enhance_editor';
import ColorizationEditor from './components/dd_editor';
import ArtEditor from './components/ArtEditor';
import BlurEditor from './components/BlurEditor';
import BackgroundRemovalEditor from './components/BackgroundRemovalEditor';

function App() {
  const [view, setView] = useState('upload');
  const [currentImage, setCurrentImage] = useState(null);
  const [editorMode, setEditorMode] = useState('normal');

  const handleImageUpload = (imageData) => {
    setCurrentImage(imageData);
    setView('editor');
  };

  const handleReset = () => {
    setCurrentImage(null);
    setView('upload');
  };

  return (
    <div className="min-h-screen bg-white">
      {view === 'upload' ? (
        <div>
          {/* Mode Selection */}
          <div className="flex justify-center pt-8 pb-6">
            <div className="inline-flex rounded-lg border border-gray-200 p-1 bg-white">
              <button
                onClick={() => setEditorMode('normal')}
                className={`px-4 py-2 rounded-md text-sm font-medium ${
                  editorMode === 'normal'
                    ? 'bg-gray-900 text-white'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Normal Mode
              </button>
              <button
                onClick={() => setEditorMode('powerpaint')}
                className={`px-4 py-2 rounded-md text-sm font-medium ${
                  editorMode === 'powerpaint'
                    ? 'bg-gray-900 text-white'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                PowerPaint Mode
              </button>
              <button
                onClick={() => setEditorMode('outpaint')}
                className={`px-4 py-2 rounded-md text-sm font-medium ${
                  editorMode === 'outpaint'
                    ? 'bg-gray-900 text-white'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Outpaint Mode
              </button>
              <button
                onClick={() => setEditorMode('enhance')}
                className={`px-4 py-2 rounded-md text-sm font-medium ${
                  editorMode === 'enhance'
                    ? 'bg-gray-900 text-white'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Enhance Mode
              </button>
              <button
                onClick={() => setEditorMode('colorize')}
                className={`px-4 py-2 rounded-md text-sm font-medium ${
                  editorMode === 'colorize'
                    ? 'bg-gray-900 text-white'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Colorize Mode
              </button>
              <button
                onClick={() => setEditorMode('art')}
                className={`px-4 py-2 rounded-md text-sm font-medium ${
                  editorMode === 'art'
                    ? 'bg-gray-900 text-white'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Art Mode
              </button>
              <button
                onClick={() => setEditorMode('blur')}
                className={`px-4 py-2 rounded-md text-sm font-medium ${
                  editorMode === 'blur'
                    ? 'bg-gray-900 text-white'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Blur Mode
              </button>
              <button
                onClick={() => setEditorMode('background-removal')}
                className={`px-4 py-2 rounded-md text-sm font-medium ${
                  editorMode === 'background-removal'
                    ? 'bg-gray-900 text-white'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Remove Background
              </button>
            </div>
          </div>
          <ImageUploader onImageUpload={handleImageUpload} />
        </div>
      ) : (
        <>
          {editorMode === 'normal' && (
            <Editor 
              initialImage={currentImage} 
              onReset={handleReset} 
            />
          )}
          {editorMode === 'powerpaint' && (
            <PowerPaintEditor 
              initialImage={currentImage} 
              onReset={handleReset} 
            />
          )}
          {editorMode === 'outpaint' && (
            <OutpaintEditor 
              initialImage={currentImage} 
              onReset={handleReset} 
            />
          )}
          {editorMode === 'enhance' && (
            <EnhanceEditor 
              initialImage={currentImage} 
              onReset={handleReset} 
            />
          )}
          {editorMode === 'colorize' && (
            <ColorizationEditor 
              initialImage={currentImage} 
              onReset={handleReset} 
            />
          )}
          {editorMode === 'art' && (
            <ArtEditor 
              initialImage={currentImage} 
              onReset={handleReset} 
            />
          )}
          {editorMode === 'blur' && (
            <BlurEditor 
              initialImage={currentImage} 
              onReset={handleReset} 
            />
          )}
          {editorMode === 'background-removal' && (
            <BackgroundRemovalEditor
              initialImage={currentImage}
              onReset={handleReset}
            />
          )}
        </>
      )}
    </div>
  );
}

export default App;