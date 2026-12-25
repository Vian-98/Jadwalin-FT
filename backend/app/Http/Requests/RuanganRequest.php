<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class RuanganRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $id = $this->route('id');

        return [
            'nama' => ['required', 'string', 'max:255'],
            'kode' => ['required', 'string', 'max:50', Rule::unique('ruangan', 'kode')->ignore($id)],
            'gedung_id' => ['required', 'integer', 'exists:gedung,id'],
            'lantai' => ['required', 'string', 'max:20'],
            'kapasitas' => ['required', 'integer', 'min:1', 'max:10000'],
            'minimal_mahasiswa' => ['sometimes', 'integer', 'min:0', 'lte:kapasitas'],
            'fasilitas' => ['sometimes', 'array'],
            'fasilitas.tv' => ['sometimes', 'integer', 'min:0'],
            'fasilitas.papan_tulis' => ['sometimes', 'integer', 'min:0'],
            'fasilitas.ac' => ['sometimes', 'integer', 'min:0'],
            'fasilitas.proyektor' => ['sometimes', 'integer', 'min:0'],
            'fasilitas.gorden_layar' => ['sometimes', 'boolean'],
            'fasilitas.kursi_mahasiswa' => ['sometimes', 'integer', 'min:0'],
            'fasilitas.meja_dosen' => ['sometimes', 'integer', 'min:0'],
            'fasilitas.kipas_angin' => ['sometimes', 'integer', 'min:0'],
            'fasilitas.jaringan_internet' => ['sometimes', 'boolean'],
            'kondisi' => ['required', Rule::in(['baik', 'rusak_ringan', 'rusak_berat'])],
            'is_active' => ['sometimes', 'boolean'],
            'catatan' => ['nullable', 'string'],
        ];
    }
}
