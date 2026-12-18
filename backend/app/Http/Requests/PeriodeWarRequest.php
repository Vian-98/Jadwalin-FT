<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class PeriodeWarRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $required = $this->isMethod('post') ? 'required' : 'sometimes';

        return [
            'nama' => [$required, 'string', 'max:255'],
            'semester' => [$required, Rule::in(['Ganjil', 'Genap', 'Pendek'])],
            'tahun_akademik' => [$required, 'string', 'max:20'],
            'tanggal_mulai_war' => [$required, 'date'],
            'tanggal_akhir_war' => [$required, 'date'],
            'tanggal_berlaku_mulai' => [$required, 'date'],
            'tanggal_berlaku_akhir' => [$required, 'date'],
            'persentase_lock' => ['sometimes', 'integer', 'min:0', 'max:100'],
            'batas_prioritas_pemilik_at' => ['nullable', 'date'],
            'jam_mulai_operasional' => ['sometimes', 'date_format:H:i'],
            'jam_akhir_operasional' => ['sometimes', 'date_format:H:i'],
            'durasi_slot_menit' => ['sometimes', 'integer', 'min:10', 'max:240'],
            'hari_operasional' => ['sometimes', 'array', 'min:1'],
            'hari_operasional.*' => ['integer', 'min:0', 'max:6'],
            'batas_batal_jam' => ['sometimes', 'integer', 'min:0', 'max:720'],
        ];
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($v) {
            $mulaiWar = $this->input('tanggal_mulai_war', $this->route('id') ? null : null);
            $akhirWar = $this->input('tanggal_akhir_war');
            if ($mulaiWar && $akhirWar && strtotime((string) $mulaiWar) >= strtotime((string) $akhirWar)) {
                $v->errors()->add('tanggal_akhir_war', 'Tanggal akhir war harus setelah tanggal mulai war.');
            }

            $mulaiBerlaku = $this->input('tanggal_berlaku_mulai');
            $akhirBerlaku = $this->input('tanggal_berlaku_akhir');
            if ($mulaiBerlaku && $akhirBerlaku && strtotime((string) $mulaiBerlaku) > strtotime((string) $akhirBerlaku)) {
                $v->errors()->add('tanggal_berlaku_akhir', 'Tanggal berlaku akhir tidak boleh sebelum tanggal berlaku mulai.');
            }

            $jamMulai = $this->input('jam_mulai_operasional');
            $jamAkhir = $this->input('jam_akhir_operasional');
            if ($jamMulai && $jamAkhir && strtotime((string) $jamMulai) >= strtotime((string) $jamAkhir)) {
                $v->errors()->add('jam_akhir_operasional', 'Jam akhir operasional harus setelah jam mulai operasional.');
            }
        });
    }
}
